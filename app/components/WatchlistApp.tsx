"use client";
import React, { useMemo, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { nanoid } from "nanoid";
import { DragDropContext, Droppable, Draggable, DropResult } from "@hello-pangea/dnd";
import { motion, AnimatePresence } from "framer-motion";

export type MediaType = "movie" | "tv";
export type CategoryKey = "watched" | "watching" | "planning" | "dropped";

export interface Item {
  id: string;
  title: string;
  poster: string;
  type: MediaType;
  rating: number | null;
  notes?: string;
}

interface StoreState {
  sidebarCollapsed: boolean;
  filterTab: Record<CategoryKey, "all" | MediaType>;
  lists: Record<CategoryKey, Item[]>;
  addItem: (category: CategoryKey, item: Item) => void;
  moveItem: (from: CategoryKey, to: CategoryKey, itemId: string, toIndex?: number) => void;
  updateItem: (category: CategoryKey, itemId: string, update: Partial<Item>) => void;
  deleteItem: (category: CategoryKey, itemId: string) => void;
  setSidebarCollapsed: (v: boolean) => void;
  setFilter: (cat: CategoryKey, v: "all" | MediaType) => void;
  importData: (json: string) => void;
  exportData: () => string;
}

const useStore = create<StoreState>()(
  persist(
    (set, get) => ({
      sidebarCollapsed: false,
      filterTab: { watched: "all", watching: "all", planning: "all", dropped: "all" },
      lists: seedLists(),
      addItem: (category, item) =>
        set((s) => ({ lists: { ...s.lists, [category]: [item, ...s.lists[category]] } })),
      moveItem: (from, to, itemId, toIndex) =>
        set((s) => {
          const fromArr = [...s.lists[from]];
          const idx = fromArr.findIndex((i) => i.id === itemId);
          if (idx === -1) return {} as any;
          const [moved] = fromArr.splice(idx, 1);
          const toArr = [...s.lists[to]];
          const insertAt = toIndex ?? 0;
          toArr.splice(insertAt, 0, moved);
          return { lists: { ...s.lists, [from]: fromArr, [to]: toArr } };
        }),
      updateItem: (category, itemId, update) =>
        set((s) => ({
          lists: {
            ...s.lists,
            [category]: s.lists[category].map((it) => (it.id === itemId ? { ...it, ...update } : it)),
          },
        })),
      deleteItem: (category, itemId) =>
        set((s) => ({ lists: { ...s.lists, [category]: s.lists[category].filter((i) => i.id !== itemId) } })),
      setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
      setFilter: (cat, v) => set((s) => ({ filterTab: { ...s.filterTab, [cat]: v } })),
      importData: (json) => {
        try {
          const parsed = JSON.parse(json);
          if (parsed && parsed.lists && parsed.filterTab) {
            set({ lists: parsed.lists, filterTab: parsed.filterTab });
          }
        } catch {}
      },
      exportData: () => {
        const { lists, filterTab } = get();
        return JSON.stringify({ lists, filterTab }, null, 2);
      },
    }),
    { name: "watchlist-app" }
  )
);

function seedLists(): StoreState["lists"] {
  const demo = (title: string, type: MediaType, poster: string): Item => ({ id: nanoid(), title, type, poster, rating: null });
  return {
    watched: [
      demo("The Matrix", "movie", "https://image.tmdb.org/t/p/w342/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg"),
      demo("Chernobyl", "tv", "https://image.tmdb.org/t/p/w342/hlLXt2tOPT6RRnjiUmoxyG1LTFi.jpg"),
      demo("Blade Runner 2049", "movie", "https://image.tmdb.org/t/p/w342/aMpyrCizvS4RqykmB3X3DcZ0Urz.jpg"),
    ],
    watching: [
      demo("Severance", "tv", "https://image.tmdb.org/t/p/w342/1K3N9GMWvHDZFh9vDOMkMt2rt7x.jpg"),
      demo("Dune: Part Two", "movie", "https://image.tmdb.org/t/p/w342/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg"),
      demo("The Bear", "tv", "https://image.tmdb.org/t/p/w342/zQvVvYHWwZBwbNG0Ax7Anxr1j7x.jpg"),
    ],
    planning: [
      demo("Oppenheimer", "movie", "https://image.tmdb.org/t/p/w342/bNGjQjdbaS7YrGS0ZxgxYkW0E4h.jpg"),
      demo("Dark", "tv", "https://image.tmdb.org/t/p/w342/3iFm6Kz7iYoFaEcj4fLyZHAmTQA.jpg"),
      demo("Mad Max: Fury Road", "movie", "https://image.tmdb.org/t/p/w342/kqjL17yufvn9OVLyXYpvtyrFfak.jpg"),
    ],
    dropped: [
      demo("The Witcher", "tv", "https://image.tmdb.org/t/p/w342/7vjaCdMw15FEbXyLQTVa04URsPm.jpg"),
      demo("Morbius", "movie", "https://image.tmdb.org/t/p/w342/6JjfSchsU6daXk2AKX8EEBjO3Fm.jpg"),
    ],
  };
}

const categories: { key: CategoryKey; title: string }[] = [
  { key: "watching", title: "Currently Watching" },
  { key: "planning", title: "Planning to Watch" },
  { key: "watched", title: "Watched" },
  { key: "dropped", title: "Dropped" },
];

function useSearchApi() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);

  async function search(q: string) {
    setQuery(q);
    if (!q.trim()) {
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      const [itunes, tvmaze] = await Promise.all([
        fetch(`https://itunes.apple.com/search?media=movie&term=${encodeURIComponent(q)}`).then((r) => r.json()).catch(() => ({ results: [] })),
        fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`).then((r) => r.json()).catch(() => []),
      ]);
      const itunesItems: Item[] = (itunes.results || []).slice(0, 6).map((r: any) => ({
        id: nanoid(),
        title: r.trackName || r.collectionName || "Movie",
        poster: r.artworkUrl100?.replace("100x100bb.jpg", "300x300bb.jpg") || "",
        type: "movie",
        rating: null,
      }));
      const tvItems: Item[] = (tvmaze || []).slice(0, 6).map((s: any) => ({
        id: nanoid(),
        title: s.show?.name || "TV Show",
        poster: s.show?.image?.medium || "",
        type: "tv",
        rating: null,
      }));
      setResults([...itunesItems, ...tvItems]);
    } finally {
      setLoading(false);
    }
  }

  return { query, results, loading, search };
}

function RatingSelector({ value, onSelect }: { value: number | null; onSelect: (v: number) => void }) {
  const options = Array.from({ length: 10 }, (_, i) => i + 1);
  return (
    <div className="flex gap-2">
      {options.map((n) => (
        <button
          key={n}
          className={`btn ${value === n ? "glass-strong" : "glass"}`}
          onClick={() => onSelect(n)}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

function EditPanel({ open, item, category, onClose }: { open: boolean; item: Item | null; category: CategoryKey; onClose: () => void }) {
  const updateItem = useStore((s) => s.updateItem);
  const deleteItem = useStore((s) => s.deleteItem);

  if (!open || !item) return null;
  return (
    <div className="modal" onClick={onClose}>
      <AnimatePresence>
        <motion.div
          className="modal-panel glass-strong rounded shadow-glass fade-in"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex justify-between items-center p-4">
            <div className="text-xl font-semibold">Edit</div>
            <button className="btn" onClick={onClose}>✕</button>
          </div>
          <div className="grid" style={{ gridTemplateColumns: "200px 1fr", gap: 16, padding: 16 }}>
            <div>
              <img src={item.poster || ""} alt={item.title} />
              <input
                className="input mt-2"
                placeholder="Poster URL"
                defaultValue={item.poster}
                onBlur={(e) => updateItem(category, item.id, { poster: e.target.value })}
              />
            </div>
            <div className="grid gap-3">
              <input
                className="input"
                placeholder="Title"
                defaultValue={item.title}
                onBlur={(e) => updateItem(category, item.id, { title: e.target.value })}
              />
              <div className="flex items-center gap-3">
                <span className="badge text-sm">{item.type === "movie" ? "Movie" : "TV"}</span>
                <RatingSelector value={item.rating} onSelect={(v) => updateItem(category, item.id, { rating: v })} />
              </div>
              <textarea
                className="input"
                placeholder="Notes"
                rows={6}
                defaultValue={item.notes || ""}
                onBlur={(e) => updateItem(category, item.id, { notes: e.target.value })}
              />
              <div className="flex gap-2">
                <button className="btn" onClick={() => { deleteItem(category, item.id); onClose(); }}>Delete</button>
                <button className="btn" onClick={onClose}>Close</button>
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Card({ item, onOpen }: { item: Item; onOpen: () => void }) {
  return (
    <div className="card hover:elevate transition">
      <div style={{ aspectRatio: "2/3" }}>
        <img src={item.poster || ""} alt={item.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} onClick={onOpen} />
      </div>
      <div className="p-2">
        <div className="text-sm font-semibold" title={item.title}>
          {item.title}
        </div>
        <div className="flex items-center gap-2 opacity-80 text-sm">
          <span className="badge">{item.type === "movie" ? "Movie" : "TV"}</span>
          {item.rating ? <span>★ {item.rating}</span> : <span className="opacity-60">No score</span>}
        </div>
      </div>
    </div>
  );
}

function CategorySection({ cat, title }: { cat: CategoryKey; title: string }) {
  const store = useStore();
  const [activeItem, setActiveItem] = useState<Item | null>(null);
  const tab = store.filterTab[cat];
  const items = useMemo(() => store.lists[cat].filter((i) => (tab === "all" ? true : i.type === tab)), [store.lists, cat, tab]);

  return (
    <div className="glass rounded shadow-glass p-3">
      <div className="section-title">
        <h3>{title}</h3>
        <div className="flex gap-2 text-sm">
          {(["all", "movie", "tv"] as const).map((t) => (
            <button key={t} className={`btn ${tab === t ? "glass-strong" : "glass"}`} onClick={() => store.setFilter(cat, t)}>
              {t === "all" ? "All" : t.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <Droppable droppableId={cat} direction="vertical" renderClone={undefined}>
        {(provided) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className="grid grid-cols-4"
            style={{ gap: 12, minHeight: 160 }}
          >
            <AnimatePresence initial={false}>
              {items.map((it, idx) => (
                <Draggable draggableId={`${cat}-${it.id}`} index={idx} key={it.id}>
                  {(dragProvided, snapshot) => (
                    <div
                      ref={dragProvided.innerRef}
                      {...dragProvided.draggableProps}
                      {...dragProvided.dragHandleProps}
                      style={{ ...dragProvided.draggableProps.style }}
                    >
                      <motion.div
                        layout
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.98 }}
                        transition={{ duration: 0.15 }}
                      >
                        <Card item={it} onOpen={() => setActiveItem(it)} />
                      </motion.div>
                    </div>
                  )}
                </Draggable>
              ))}
              {provided.placeholder}
            </AnimatePresence>
          </div>
        )}
      </Droppable>
      <EditPanel open={!!activeItem} item={activeItem} category={cat} onClose={() => setActiveItem(null)} />
    </div>
  );
}

function Sidebar() {
  const collapsed = useStore((s) => s.sidebarCollapsed);
  const setCollapsed = useStore((s) => s.setSidebarCollapsed);
  const addItem = useStore((s) => s.addItem);
  const { query, results, loading, search } = useSearchApi();
  const [manual, setManual] = useState({ title: "", poster: "", type: "movie" as MediaType });

  return (
    <div className="sidebar">
      <div className="toggle">
        <button className="btn rounded-full glass-strong shadow-glass" onClick={() => setCollapsed(!collapsed)} title={collapsed ? "Open" : "Close"}>
          {collapsed ? "»" : "«"}
        </button>
      </div>

      <div className={`grid gap-3 ${collapsed ? "p-2" : "p-3"}`} style={{ width: collapsed ? 48 : 280 }}>
        {!collapsed && (
          <>
            <div className="glass rounded shadow-glass p-3">
              <input className="input" placeholder="Search movies, shows" value={query} onChange={(e) => search(e.target.value)} />
              {query && (
                <div className="grid gap-2 p-2" style={{ maxHeight: 260, overflowY: "auto" }}>
                  {loading ? (
                    <div className="text-sm opacity-80">Loading…</div>
                  ) : results.length ? (
                    results.map((r) => (
                      <button
                        key={r.id}
                        className="btn justify-between hover:elevate transition"
                        onClick={() => addItem("planning", r)}
                        title="Add to Planning"
                      >
                        <span className="text-sm">{r.title}</span>
                        <span className="badge text-sm">{r.type === "movie" ? "Movie" : "TV"}</span>
                      </button>
                    ))
                  ) : (
                    <div className="text-sm opacity-60">No results</div>
                  )}
                </div>
              )}
            </div>

            <div className="glass rounded shadow-glass p-3">
              <div className="text-sm font-semibold mb-2">Manual add</div>
              <input className="input mb-2" placeholder="Title" value={manual.title} onChange={(e) => setManual({ ...manual, title: e.target.value })} />
              <input className="input mb-2" placeholder="Poster URL" value={manual.poster} onChange={(e) => setManual({ ...manual, poster: e.target.value })} />
              <div className="flex gap-2 mb-2">
                {(["movie", "tv"] as const).map((t) => (
                  <button key={t} className={`btn ${manual.type === t ? "glass-strong" : "glass"}`} onClick={() => setManual({ ...manual, type: t })}>
                    {t.toUpperCase()}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                {(["planning", "watching", "watched", "dropped"] as const).map((c) => (
                  <button
                    key={c}
                    className="btn"
                    onClick={() => {
                      if (!manual.title.trim()) return;
                      addItem(c, { id: nanoid(), title: manual.title, poster: manual.poster, type: manual.type, rating: null });
                      setManual({ title: "", poster: "", type: "movie" });
                    }}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <ImportExport />

            <div className="glass rounded shadow-glass p-3">
              <div className="text-sm font-semibold mb-2">Settings</div>
              <div className="text-sm opacity-60">Minimal settings</div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ImportExport() {
  const exportData = useStore((s) => s.exportData);
  const importData = useStore((s) => s.importData);
  const [show, setShow] = useState(false);
  const [text, setText] = useState("");
  return (
    <div className="glass rounded shadow-glass p-3">
      <div className="flex justify-between items-center">
        <div className="text-sm font-semibold">Backup</div>
        <div className="flex gap-2">
          <button className="btn" onClick={() => { setText(exportData()); setShow(true); }}>Export</button>
          <button className="btn" onClick={() => setShow(true)}>Import</button>
        </div>
      </div>
      {show && (
        <div className="grid gap-2 mt-2">
          <textarea className="input" rows={6} placeholder="Paste JSON" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="flex gap-2">
            <button className="btn" onClick={() => setText(exportData())}>Refresh</button>
            <button className="btn" onClick={() => importData(text)}>Apply</button>
            <button className="btn" onClick={() => setShow(false)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function WatchlistApp() {
  const collapsed = useStore((s) => s.sidebarCollapsed);
  const moveItem = useStore((s) => s.moveItem);

  function onDragEnd(result: DropResult) {
    const { destination, source, draggableId } = result;
    if (!destination) return;
    const from = source.droppableId as CategoryKey;
    const to = destination.droppableId as CategoryKey;
    const itemId = draggableId.split("-").slice(1).join("-");
    moveItem(from, to, itemId, destination.index);
  }

  return (
    <div className={`app ${collapsed ? "sidebar-collapsed" : ""}`}>
      <Sidebar />
      <div className="grid grid-cols-2" style={{ gap: 16 }}>
        <DragDropContext onDragEnd={onDragEnd}>
          {categories.map((c) => (
            <CategorySection key={c.key} cat={c.key} title={c.title} />
          ))}
        </DragDropContext>
      </div>
    </div>
  );
}
