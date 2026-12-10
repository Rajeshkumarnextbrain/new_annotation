import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  BarChart3,
  Check,
  Download,
  FileText,
  Folder,
  FolderOpen,
  FolderOutput,
  Image as ImageIcon,
  Layers,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Tags,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  RemixBox,
  RemixClassItem,
  RemixClassMappingInput,
  RemixImageItem,
  RemixSessionDetail,
  RemixSessionSummary,
} from '../types';

interface TargetClassDraft {
  id: number;
  name: string;
  color: string;
}

function TargetClassPicker({
  value,
  targetClasses,
  onChange,
}: {
  value: number | 'drop';
  targetClasses: TargetClassDraft[];
  onChange: (val: number | 'drop') => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 280,
  });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selected = value === 'drop' ? null : targetClasses.find((tc) => tc.id === value);
  const isDrop = value === 'drop' || !selected;

  const openMenu = () => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const menuHeight = 280;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow >= menuHeight || spaceBelow >= rect.top ? rect.bottom + 4 : Math.max(8, rect.top - menuHeight - 4);
    setPos({
      top,
      left: rect.left,
      width: Math.max(260, rect.width),
    });
    setQuery('');
    setOpen(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return targetClasses;
    return targetClasses.filter(
      (tc) => tc.name.toLowerCase().includes(q) || String(tc.id).includes(q)
    );
  }, [targetClasses, query]);

  return (
    <div className="relative w-full">
      <button
        ref={btnRef}
        type="button"
        onClick={() => (open ? setOpen(false) : openMenu())}
        className={`w-full border rounded-lg px-2.5 py-1.5 font-mono-label text-xs flex items-center justify-between gap-2 cursor-pointer text-left transition-colors ${
          isDrop
            ? 'bg-white border-[#E8553D]/40 text-[#C83E28] hover:border-[#E8553D]'
            : 'bg-white border-[#0B7A6F] text-[#0B7A6F] font-bold hover:bg-[#0B7A6F]/5'
        }`}
      >
        <span className="flex items-center gap-2 truncate">
          {selected ? (
            <>
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: selected.color }}
              />
              <span className="truncate">
                [{selected.id}] {selected.name}
              </span>
            </>
          ) : (
            <span>— Drop / Delete Class &amp; Boxes —</span>
          )}
        </span>
        <span className="text-[10px] opacity-70 shrink-0">▼</span>
      </button>

      {open && (
        <div
          ref={menuRef}
          style={{ top: pos.top, left: pos.left, width: pos.width }}
          className="fixed z-50 bg-white border border-[#13241F] rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[280px]"
        >
          <div className="p-2 border-b border-[#E2E7E4] bg-[#EEF2EF]">
            <input
              ref={inputRef}
              type="text"
              placeholder="Search ID or class name..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full bg-white border border-[#C4CCC7] rounded px-2.5 py-1 text-xs font-mono-label focus:outline-none focus:border-[#0B7A6F]"
            />
          </div>
          <div className="overflow-y-auto flex-1 divide-y divide-[#F1F4F2]">
            <button
              type="button"
              onClick={() => {
                onChange('drop');
                setOpen(false);
              }}
              className={`w-full px-3 py-2 text-left font-mono-label text-xs cursor-pointer hover:bg-[#E8553D]/10 flex items-center justify-between ${
                isDrop ? 'bg-[#E8553D]/10 text-[#C83E28] font-bold' : 'text-[#C83E28]'
              }`}
            >
              <span>— Drop / Delete Class &amp; Boxes —</span>
              {isDrop && <Check className="w-3.5 h-3.5" />}
            </button>
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-[#76817B]">
                No matching target class
              </div>
            ) : (
              filtered.map((tc) => {
                const active = selected?.id === tc.id;
                return (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => {
                      onChange(tc.id);
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left font-mono-label text-xs cursor-pointer hover:bg-[#EEF2EF] flex items-center justify-between gap-2 ${
                      active ? 'bg-[#0B7A6F]/10 text-[#0B7A6F] font-bold' : 'text-[#13241F]'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: tc.color }}
                      />
                      <span className="truncate">
                        [{tc.id}] {tc.name}
                      </span>
                    </span>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const PALETTE = [
  '#E8553D',
  '#0B7A6F',
  '#3B82F6',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#10B981',
  '#6366F1',
  '#EF4444',
  '#14B8A6',
];

export function DatasetRemixer() {
  const [sessions, setSessions] = useState<RemixSessionSummary[]>([]);
  const [active, setActive] = useState<RemixSessionDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [workspaceTab, setWorkspaceTab] = useState<'classes' | 'images' | 'export'>('classes');
  const [schemaConfirmed, setSchemaConfirmed] = useState(false);

  // Export & Rename state
  const [renameMode, setRenameMode] = useState<'none' | 'prefix' | 'suffix' | 'full' | 'datetime_prefix'>('none');
  const [renameValue, setRenameValue] = useState('');
  const [addDatetimePrefix, setAddDatetimePrefix] = useState(false);

  // Load dataset form state
  const [folderPath, setFolderPath] = useState('');
  const [datasetName, setDatasetName] = useState('');
  const [showLoader, setShowLoader] = useState(true);
  const [dragOverZip, setDragOverZip] = useState(false);
  const zipInputRef = useRef<HTMLInputElement | null>(null);

  // Visual Folder Browser Modal
  const [browserOpen, setBrowserOpen] = useState(false);
  const [browserMode, setBrowserMode] = useState<'load' | 'export'>('load');
  const [newSubfolderName, setNewSubfolderName] = useState('');
  const [browserLoading, setBrowserLoading] = useState(false);
  const [browserPath, setBrowserPath] = useState('');
  const [browserParent, setBrowserParent] = useState<string | null>(null);
  const [browserIsYolo, setBrowserIsYolo] = useState(false);
  const [browserFolders, setBrowserFolders] = useState<
    { name: string; path: string; is_yolo_dataset: boolean }[]
  >([]);

  // Step 1: Mandatory Target Classes + Source -> Target Mapping
  const [targetClasses, setTargetClasses] = useState<TargetClassDraft[]>([]);
  const [newTargetId, setNewTargetId] = useState('0');
  const [newTargetName, setNewTargetName] = useState('');
  const [newTargetColor, setNewTargetColor] = useState(PALETTE[0]);
  // source_id -> target_id | 'drop'
  const [sourceToTarget, setSourceToTarget] = useState<Record<number, number | 'drop'>>({});
  const [pruneEmptyOnTransform, setPruneEmptyOnTransform] = useState(true);

  // Bulk paste classes modal
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  // Gallery filter & selection state
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [splitFilter, setSplitFilter] = useState<string>('all');
  const [selectedImageIds, setSelectedImageIds] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 48;

  // Quick Box Editor Modal
  const [editingImage, setEditingImage] = useState<RemixImageItem | null>(null);
  const [editBoxes, setEditBoxes] = useState<RemixBox[]>([]);
  const [selectedBoxIdx, setSelectedBoxIdx] = useState<number | null>(null);
  const [drawClassId, setDrawClassId] = useState<number>(0);
  const [drawingRect, setDrawingRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const drawStartRef = useRef<{ x: number; y: number } | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);

  // Export to folder state
  const [exportFolderPath, setExportFolderPath] = useState('');
  const [exportOverwrite, setExportOverwrite] = useState(false);

  const initSessionState = useCallback((detail: RemixSessionDetail, confirmed: boolean) => {
    setActive(detail);
    setSchemaConfirmed(confirmed);
    setWorkspaceTab('classes');
    setSelectedImageIds(new Set());
    setPage(1);

    if (confirmed) {
      // Resuming/post-transform: pre-populate targetClasses with current classes and 1:1 mapping
      setTargetClasses(detail.classes.map((c) => ({ id: c.id, name: c.name, color: c.color })));
      const map: Record<number, number | 'drop'> = {};
      detail.classes.forEach((c) => {
        map[c.id] = c.id;
      });
      setSourceToTarget(map);
      setNewTargetId(String(detail.classes.reduce((mx, c) => Math.max(mx, c.id), -1) + 1));
    } else {
      // Fresh load: mandatory empty target schema so user explicitly defines new project class IDs
      setTargetClasses([]);
      const map: Record<number, number | 'drop'> = {};
      detail.classes.forEach((c) => {
        map[c.id] = 'drop';
      });
      setSourceToTarget(map);
      setNewTargetId('0');
    }

    if (detail.classes.length > 0) {
      setDrawClassId(detail.classes[0].id);
    }
  }, []);

  const refreshSessions = useCallback(async () => {
    try {
      const list = await api.listRemixSessions();
      setSessions(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    refreshSessions();
  }, [refreshSessions]);

  const loadBrowserDir = async (path?: string) => {
    setBrowserLoading(true);
    setError('');
    try {
      const res = await api.browseRemixFolders(path);
      setBrowserPath(res.current_path);
      setBrowserParent(res.parent_path);
      setBrowserIsYolo(res.is_yolo_dataset);
      setBrowserFolders(res.folders);
    } catch (e: any) {
      setError(e.message || 'Failed to browse folder');
    } finally {
      setBrowserLoading(false);
    }
  };

  const openFolderBrowser = (mode: 'load' | 'export' = 'load') => {
    setBrowserMode(mode);
    setBrowserOpen(true);
    const seed = mode === 'export' ? exportFolderPath.trim() : folderPath.trim();
    loadBrowserDir(seed || undefined);
  };

  const openSession = async (sessionId: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const detail = await api.getRemixSession(sessionId);
      initSessionState(detail, true);
      setShowLoader(false);
    } catch (e: any) {
      setError(e.message || 'Failed to load session');
    } finally {
      setBusy(false);
    }
  };

  const loadFolderByPath = async (targetPath: string) => {
    if (!targetPath.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const detail = await api.loadRemixFolder(targetPath.trim(), datasetName.trim() || undefined);
      initSessionState(detail, false);
      setShowLoader(false);
      refreshSessions();
    } catch (e: any) {
      setError(e.message || 'Failed to load dataset folder');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    await loadFolderByPath(folderPath);
  };

  const handleUploadZip = async (file: File) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const detail = await api.loadRemixZip(file, datasetName.trim() || undefined);
      initSessionState(detail, false);
      setShowLoader(false);
      refreshSessions();
    } catch (e: any) {
      setError(e.message || 'Failed to upload zip dataset');
    } finally {
      setBusy(false);
      if (zipInputRef.current) zipInputRef.current.value = '';
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await api.deleteRemixSession(sessionId);
      if (active?.session_id === sessionId) {
        setActive(null);
        setShowLoader(true);
      }
      refreshSessions();
    } catch (e: any) {
      setError(e.message || 'Failed to delete session');
    }
  };

  // Target class management
  const handleAddTargetClass = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newTargetName.trim();
    if (!cleanName) return;
    const parsedId = newTargetId.trim() !== '' ? Number(newTargetId.trim()) : targetClasses.reduce((mx, c) => Math.max(mx, c.id), -1) + 1;
    if (Number.isNaN(parsedId) || parsedId < 0) {
      setError('Target Class ID must be a number >= 0.');
      return;
    }
    if (targetClasses.some((c) => c.id === parsedId)) {
      setError(`Target Class ID ${parsedId} is already in your target list.`);
      return;
    }
    if (targetClasses.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
      setError(`Target Class "${cleanName}" is already in your target list.`);
      return;
    }

    setError('');
    const nextList = [...targetClasses, { id: parsedId, name: cleanName, color: newTargetColor }].sort(
      (a, b) => a.id - b.id
    );
    setTargetClasses(nextList);

    // Auto-map any source class with exact matching name if currently 'drop'
    if (active) {
      setSourceToTarget((prev) => {
        const next = { ...prev };
        active.classes.forEach((sc) => {
          if (sc.name.trim().toLowerCase() === cleanName.toLowerCase() && (next[sc.id] === undefined || next[sc.id] === 'drop')) {
            next[sc.id] = parsedId;
          }
        });
        return next;
      });
    }

    setNewTargetName('');
    const nextFreeId = nextList.reduce((mx, c) => Math.max(mx, c.id), -1) + 1;
    setNewTargetId(String(nextFreeId));
    setNewTargetColor(PALETTE[nextList.length % PALETTE.length]);
  };

  const handleRemoveTargetClass = (targetId: number) => {
    setTargetClasses((prev) => prev.filter((c) => c.id !== targetId));
    setSourceToTarget((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((k) => {
        const sid = Number(k);
        if (next[sid] === targetId) next[sid] = 'drop';
      });
      return next;
    });
  };

  const handleAutoMatchByName = () => {
    if (!active || targetClasses.length === 0) return;
    const byName = new Map<string, number>();
    targetClasses.forEach((tc) => byName.set(tc.name.trim().toLowerCase(), tc.id));
    const next: Record<number, number | 'drop'> = {};
    active.classes.forEach((sc) => {
      const matchId = byName.get(sc.name.trim().toLowerCase());
      next[sc.id] = matchId !== undefined ? matchId : 'drop';
    });
    setSourceToTarget(next);
  };

  const handleDropAll = () => {
    if (!active) return;
    const next: Record<number, number | 'drop'> = {};
    active.classes.forEach((sc) => {
      next[sc.id] = 'drop';
    });
    setSourceToTarget(next);
  };

  const handleParsePasteClasses = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const parsed: TargetClassDraft[] = [];
    const usedIds = new Set<number>();
    let autoId = 0;

    for (const line of lines) {
      // Support "0: person" or "0 person" or just "person"
      const m = line.match(/^(\d+)\s*[:=,\s]\s*(.+)$/);
      let cid: number;
      let cname: string;
      if (m) {
        cid = Number(m[1]);
        cname = m[2].replace(/^['"]|['"]$/g, '').trim();
      } else {
        while (usedIds.has(autoId)) autoId++;
        cid = autoId;
        cname = line.replace(/^['"]|['"]$/g, '').trim();
      }
      if (!cname || usedIds.has(cid)) continue;
      usedIds.add(cid);
      parsed.push({ id: cid, name: cname, color: PALETTE[cid % PALETTE.length] });
    }

    if (parsed.length === 0) {
      setError('Could not parse any valid classes.');
      return;
    }

    parsed.sort((a, b) => a.id - b.id);
    setTargetClasses(parsed);
    const nextFreeId = parsed.reduce((mx, c) => Math.max(mx, c.id), -1) + 1;
    setNewTargetId(String(nextFreeId));

    // Auto-match by name
    if (active) {
      const byName = new Map<string, number>();
      parsed.forEach((tc) => byName.set(tc.name.toLowerCase(), tc.id));
      const nextMap: Record<number, number | 'drop'> = {};
      active.classes.forEach((sc) => {
        const matchId = byName.get(sc.name.trim().toLowerCase());
        nextMap[sc.id] = matchId !== undefined ? matchId : 'drop';
      });
      setSourceToTarget(nextMap);
    }

    setPasteText('');
    setPasteModalOpen(false);
    setError('');
  };

  const handleApplySchemaAndMapping = async () => {
    if (!active) return;
    if (targetClasses.length === 0) {
      setError('Please add at least 1 target class before applying.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const targetById = new Map(targetClasses.map((tc) => [tc.id, tc]));
      const claimedTargetIds = new Set<number>();

      const mappings: RemixClassMappingInput[] = active.classes.map((sc) => {
        const tgt = sourceToTarget[sc.id] ?? 'drop';
        if (tgt === 'drop') {
          return { source_id: sc.id, action: 'delete' };
        }
        const tc = targetById.get(tgt);
        if (!tc) {
          return { source_id: sc.id, action: 'delete' };
        }
        claimedTargetIds.add(tc.id);
        return {
          source_id: sc.id,
          action: 'remap',
          target_id: tc.id,
          target_name: tc.name,
          color: tc.color,
        };
      });

      // Any target class with 0 source classes mapped to it is added as a new class
      const newClasses = targetClasses
        .filter((tc) => !claimedTargetIds.has(tc.id))
        .map((tc) => ({ id: tc.id, name: tc.name, color: tc.color }));

      const res = await api.transformRemixClasses(active.session_id, {
        mappings,
        new_classes: newClasses,
        compact_ids: false,
        prune_empty_images: pruneEmptyOnTransform,
      });

      initSessionState(res.detail, true);
      setNotice(
        `Applied target class schema (${res.detail.class_count} classes).${
          res.deleted_images > 0 ? ` Removed ${res.deleted_images} empty images.` : ''
        } You can now edit images/boxes or export.`
      );
      refreshSessions();
    } catch (e: any) {
      setError(e.message || 'Failed to apply target class schema');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSelectedImages = async () => {
    if (!active || selectedImageIds.size === 0) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api.deleteRemixImages(active.session_id, {
        image_ids: Array.from(selectedImageIds),
      });
      setActive(res.detail);
      setSelectedImageIds(new Set());
      setNotice(`Deleted ${res.removed_count} image(s) and their labels.`);
      refreshSessions();
    } catch (e: any) {
      setError(e.message || 'Failed to delete images');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAllEmpty = async () => {
    if (!active || active.empty_image_count === 0) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api.deleteRemixImages(active.session_id, { delete_empty: true });
      setActive(res.detail);
      setSelectedImageIds(new Set());
      setNotice(`Removed ${res.removed_count} empty image(s).`);
      refreshSessions();
    } catch (e: any) {
      setError(e.message || 'Failed to remove empty images');
    } finally {
      setBusy(false);
    }
  };

  const classMap = useMemo(() => {
    const map = new Map<number, RemixClassItem>();
    active?.classes.forEach((c) => map.set(c.id, c));
    return map;
  }, [active?.classes]);

  const filteredImages = useMemo(() => {
    if (!active) return [];
    const q = searchQuery.trim().toLowerCase();
    return active.images.filter((img) => {
      if (q && !img.filename.toLowerCase().includes(q)) return false;
      if (splitFilter !== 'all' && img.split !== splitFilter) return false;
      if (classFilter === 'empty') return img.boxes.length === 0;
      if (classFilter !== 'all') {
        const cid = Number(classFilter);
        if (!img.boxes.some((b) => b.class_id === cid)) return false;
      }
      return true;
    });
  }, [active, searchQuery, splitFilter, classFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredImages.length / PAGE_SIZE));
  const pagedImages = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredImages.slice(start, start + PAGE_SIZE);
  }, [filteredImages, page]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const toggleSelectImage = (id: string) => {
    setSelectedImageIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openBoxEditor = (img: RemixImageItem) => {
    setEditingImage(img);
    setEditBoxes(img.boxes.map((b) => ({ ...b })));
    setSelectedBoxIdx(null);
    if (active && active.classes.length > 0 && !active.classes.some((c) => c.id === drawClassId)) {
      setDrawClassId(active.classes[0].id);
    }
  };

  const getRelPoint = (clientX: number, clientY: number) => {
    const el = canvasWrapRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !active || active.classes.length === 0) return;
    const pt = getRelPoint(e.clientX, e.clientY);
    drawStartRef.current = pt;
    setDrawingRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
    setSelectedBoxIdx(null);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!drawStartRef.current) return;
    const pt = getRelPoint(e.clientX, e.clientY);
    const sx = drawStartRef.current.x;
    const sy = drawStartRef.current.y;
    setDrawingRect({
      x: Math.min(sx, pt.x),
      y: Math.min(sy, pt.y),
      w: Math.abs(pt.x - sx),
      h: Math.abs(pt.y - sy),
    });
  };

  const handleCanvasMouseUp = () => {
    if (!drawStartRef.current || !drawingRect) {
      drawStartRef.current = null;
      return;
    }
    if (drawingRect.w > 0.01 && drawingRect.h > 0.01) {
      const newBox: RemixBox = {
        class_id: drawClassId,
        cx: drawingRect.x + drawingRect.w / 2,
        cy: drawingRect.y + drawingRect.h / 2,
        w: drawingRect.w,
        h: drawingRect.h,
      };
      setEditBoxes((prev) => {
        const next = [...prev, newBox];
        setSelectedBoxIdx(next.length - 1);
        return next;
      });
    }
    drawStartRef.current = null;
    setDrawingRect(null);
  };

  const handleSaveEditedBoxes = async () => {
    if (!active || !editingImage) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.updateRemixImageBoxes(active.session_id, editingImage.id, editBoxes);
      setActive(res.detail);
      setEditingImage(null);
      setNotice(`Updated boxes on ${editingImage.filename}.`);
      refreshSessions();
    } catch (e: any) {
      setError(e.message || 'Failed to save boxes');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteEditingImage = async () => {
    if (!active || !editingImage) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.deleteRemixImages(active.session_id, {
        image_ids: [editingImage.id],
      });
      setActive(res.detail);
      setEditingImage(null);
      setNotice(`Deleted ${editingImage.filename} and its labels.`);
      refreshSessions();
    } catch (e: any) {
      setError(e.message || 'Failed to delete image');
    } finally {
      setBusy(false);
    }
  };

  const handleExportFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !exportFolderPath.trim()) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.exportRemixFolder(
        active.session_id,
        exportFolderPath.trim(),
        exportOverwrite,
        renameMode,
        renameValue,
        addDatetimePrefix
      );
      setNotice(`Exported ${res.written_images} images & labels to ${res.output_path}`);
    } catch (e: any) {
      setError(e.message || 'Failed to export folder');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSubfolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubfolderName.trim() || !browserPath) return;
    setBrowserLoading(true);
    setError('');
    try {
      const res = await api.createRemixFolder(browserPath, newSubfolderName.trim());
      setNewSubfolderName('');
      await loadBrowserDir(res.path);
    } catch (e: any) {
      setError(e.message || 'Failed to create folder');
      setBrowserLoading(false);
    }
  };

  const previewDatetime = useMemo(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
  }, [renameMode, renameValue, addDatetimePrefix]);

  const previewStem = useMemo(() => {
    const sampleOrig = active?.images[0]?.filename
      ? active.images[0].filename.replace(/\.[^/.]+$/, '')
      : 'frame_001';
    const val = renameValue.trim();
    let stem = sampleOrig;
    if (renameMode === 'prefix' && val) stem = `${val}_${sampleOrig}`;
    else if (renameMode === 'suffix' && val) stem = `${sampleOrig}_${val}`;
    else if (renameMode === 'full') stem = val ? `${val}_1` : '1';
    else if (renameMode === 'datetime_prefix') stem = `${previewDatetime}_${sampleOrig}`;

    if (addDatetimePrefix && renameMode !== 'datetime_prefix') {
      stem = `${previewDatetime}_${stem}`;
    }
    return stem;
  }, [active?.images, renameMode, renameValue, addDatetimePrefix, previewDatetime]);

  return (
    <div className="flex-1 p-6 max-w-[1520px] w-full mx-auto space-y-5">
      {/* Top Header */}
      <div className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#E8553D]/12 border border-[#E8553D]/30 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5 text-[#E8553D]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-[#13241F] tracking-tight">Dataset Remixer</h1>
              <span className="px-2 py-0.5 rounded-full bg-[#0B7A6F]/12 text-[#0B7A6F] font-mono-label text-[10px] font-bold">
                STANDALONE
              </span>
            </div>
            <p className="text-xs text-[#76817B] mt-0.5">
              1. Define your target project&apos;s class IDs → 2. Map or drop source classes → 3. Edit images/boxes &amp; export.
            </p>
          </div>
        </div>

        {active && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowLoader((v) => !v)}
              className="px-3.5 py-2 rounded-lg border border-[#C4CCC7] bg-white hover:bg-[#E2E7E4] font-mono-label text-xs cursor-pointer flex items-center gap-1.5 transition-colors"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#13241F]" />
              {showLoader ? 'Hide Loader' : 'Switch Dataset'}
            </button>
            <button
              disabled={!schemaConfirmed}
              onClick={() => schemaConfirmed && setWorkspaceTab('export')}
              title={schemaConfirmed ? 'Open Export & Class Distribution page' : 'Apply target class IDs first'}
              className="px-3.5 py-2 rounded-lg bg-[#0B7A6F] hover:bg-[#096158] disabled:opacity-45 disabled:cursor-not-allowed text-white font-mono-label text-xs cursor-pointer flex items-center gap-1.5 shadow-sm transition-colors"
            >
              {!schemaConfirmed ? <Lock className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              Go to Export
            </button>
          </div>
        )}
      </div>

      {/* Status Alerts */}
      {error && (
        <div className="bg-[#E8553D]/10 border border-[#E8553D]/50 rounded-xl text-[#C83E28] px-4 py-3 text-xs font-mono-label flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="cursor-pointer p-1 hover:bg-[#E8553D]/10 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {notice && (
        <div className="bg-[#0B7A6F]/10 border border-[#0B7A6F]/40 rounded-xl text-[#0B7A6F] px-4 py-3 text-xs font-mono-label flex items-center justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="cursor-pointer p-1 hover:bg-[#0B7A6F]/10 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Loader & Recent Sessions */}
      {(showLoader || !active) && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Local Folder Card */}
            <form
              onSubmit={handleLoadFolder}
              className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-5 shadow-sm flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm text-[#13241F]">
                    <FolderOpen className="w-4 h-4 text-[#E8553D]" />
                    Open Local Dataset Folder
                  </div>
                  <span className="font-mono-label text-[10px] px-2 py-0.5 rounded-full bg-[#E8553D]/10 text-[#E8553D]">
                    FAST · NO UPLOAD
                  </span>
                </div>
                <p className="text-xs text-[#76817B] leading-relaxed">
                  Browse directly on your machine (supports large datasets with 20,000+ images instantly). Works with <code className="bg-[#E2E7E4] px-1 rounded">train/val/test</code> or flat <code className="bg-[#E2E7E4] px-1 rounded">images/ + labels/</code>.
                </p>

                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="/path/to/your_yolo_dataset"
                    value={folderPath}
                    onChange={(e) => setFolderPath(e.target.value)}
                    className="flex-1 bg-white border border-[#C4CCC7] rounded-lg px-3 py-2 text-xs font-mono-label focus:outline-none focus:border-[#E8553D]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => openFolderBrowser('load')}
                    className="px-3.5 py-2 rounded-lg border border-[#13241F] bg-white hover:bg-[#E2E7E4] text-[#13241F] font-mono-label text-xs cursor-pointer flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    <Folder className="w-3.5 h-3.5 text-[#E8553D]" />
                    Browse...
                  </button>
                </div>

                <input
                  type="text"
                  placeholder="New dataset name (optional)"
                  value={datasetName}
                  onChange={(e) => setDatasetName(e.target.value)}
                  className="w-full bg-white border border-[#C4CCC7] rounded-lg px-3 py-2 text-xs font-mono-label focus:outline-none focus:border-[#E8553D]"
                />
              </div>

              <button
                type="submit"
                disabled={busy || !folderPath.trim()}
                className="w-full py-2.5 rounded-lg bg-[#E8553D] hover:bg-[#C83E28] disabled:opacity-45 text-white font-mono-label text-xs cursor-pointer shadow-sm transition-colors"
              >
                {busy ? 'Loading Dataset...' : 'Load Folder into Remixer'}
              </button>
            </form>

            {/* ZIP Upload Card */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverZip(true);
              }}
              onDragLeave={() => setDragOverZip(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverZip(false);
                const f = e.dataTransfer.files?.[0];
                if (f && f.name.toLowerCase().endsWith('.zip')) {
                  handleUploadZip(f);
                } else if (f) {
                  setError('Please drop a .zip file, or use "Browse..." on the left for folders.');
                }
              }}
              className={`bg-[#EEF2EF] border rounded-xl p-5 shadow-sm flex flex-col justify-between space-y-4 transition-colors ${
                dragOverZip
                  ? 'border-[#0B7A6F] ring-2 ring-[#0B7A6F]/30 bg-[#0B7A6F]/5'
                  : 'border-[#C4CCC7]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center gap-2 font-bold text-sm text-[#13241F]">
                  <Upload className="w-4 h-4 text-[#0B7A6F]" />
                  Upload YOLO .ZIP Archive
                </div>
                <p className="text-xs text-[#76817B] leading-relaxed">
                  Drag &amp; drop an exported YOLO <code className="bg-[#E2E7E4] px-1 rounded">.zip</code> file here, or click below to select one. Your original archive is never modified.
                </p>
                <div
                  onClick={() => zipInputRef.current?.click()}
                  className="border-2 border-dashed border-[#C4CCC7] hover:border-[#0B7A6F] rounded-lg bg-white/70 py-5 px-4 text-center cursor-pointer transition-colors"
                >
                  <Upload className="w-6 h-6 text-[#0B7A6F] mx-auto mb-1.5" />
                  <div className="text-xs font-medium text-[#13241F]">
                    Drop <span className="font-mono-label">.zip</span> here or click to browse
                  </div>
                </div>
              </div>

              <div>
                <input
                  ref={zipInputRef}
                  type="file"
                  accept=".zip"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadZip(f);
                  }}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => zipInputRef.current?.click()}
                  className="w-full py-2.5 rounded-lg bg-[#0B7A6F] hover:bg-[#096158] disabled:opacity-45 text-white font-mono-label text-xs cursor-pointer shadow-sm transition-colors"
                >
                  {busy ? 'Uploading...' : 'Select .ZIP File & Load'}
                </button>
              </div>
            </div>
          </div>

          {/* Recent Staged Sessions */}
          {sessions.length > 0 && (
            <div className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono-label text-xs font-bold text-[#13241F]">
                  RECENT REMIX WORKSPACES ({sessions.length})
                </span>
                <button
                  onClick={refreshSessions}
                  className="p-1.5 rounded-lg hover:bg-[#D8DFDB] cursor-pointer"
                  title="Refresh sessions"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#76817B]" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {sessions.map((s) => (
                  <div
                    key={s.session_id}
                    className={`p-3 rounded-lg border flex items-center justify-between gap-2 transition-colors ${
                      active?.session_id === s.session_id
                        ? 'bg-white border-[#E8553D] ring-1 ring-[#E8553D]/30'
                        : 'bg-white/80 border-[#C4CCC7] hover:border-[#13241F]/40'
                    }`}
                  >
                    <button
                      onClick={() => openSession(s.session_id)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="font-bold text-xs text-[#13241F] truncate">{s.name}</div>
                      <div className="font-mono-label text-[10px] text-[#76817B] mt-0.5">
                        {s.image_count} imgs · {s.box_count} boxes · {s.class_count} cls
                      </div>
                    </button>
                    <button
                      onClick={() => handleDeleteSession(s.session_id)}
                      className="p-1.5 rounded hover:bg-[#E8553D]/10 text-[#76817B] hover:text-[#E8553D] cursor-pointer"
                      title="Delete staged workspace"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Active Dataset Workspace */}
      {active && (
        <>
          {/* Summary Stats + Sub-Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="px-3.5 py-2 rounded-lg bg-[#EEF2EF] border border-[#C4CCC7] text-xs">
                <span className="font-mono-label text-[10px] text-[#76817B] mr-2">DATASET</span>
                <span className="font-bold text-[#13241F]">{active.name}</span>
              </div>
              <div className="px-3.5 py-2 rounded-lg bg-[#EEF2EF] border border-[#C4CCC7] font-mono-label text-xs tabular-nums">
                <span className="font-bold">{active.image_count}</span> Images
              </div>
              <div className="px-3.5 py-2 rounded-lg bg-[#EEF2EF] border border-[#C4CCC7] font-mono-label text-xs tabular-nums">
                <span className="font-bold">{active.box_count}</span> Boxes
              </div>
              <div className="px-3.5 py-2 rounded-lg bg-[#EEF2EF] border border-[#C4CCC7] font-mono-label text-xs tabular-nums">
                <span className="font-bold">{active.class_count}</span> Source Classes
              </div>
              {active.empty_image_count > 0 && (
                <div className="px-3.5 py-2 rounded-lg bg-[#E8553D]/10 border border-[#E8553D]/30 font-mono-label text-xs text-[#E8553D] tabular-nums">
                  <span className="font-bold">{active.empty_image_count}</span> Empty
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 bg-[#E2E7E4] p-1 rounded-full border border-[#C4CCC7]">
              <button
                onClick={() => setWorkspaceTab('classes')}
                className={`px-4 py-1.5 rounded-full font-mono-label text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
                  workspaceTab === 'classes'
                    ? 'bg-[#13241F] text-white'
                    : 'text-[#13241F] hover:bg-[#D8DFDB]'
                }`}
              >
                <Tags className="w-3.5 h-3.5" />
                1. Target Classes &amp; Mapping
              </button>
              <button
                disabled={!schemaConfirmed}
                onClick={() => schemaConfirmed && setWorkspaceTab('images')}
                title={
                  schemaConfirmed
                    ? 'Browse & edit images and bounding boxes'
                    : 'Apply your target class IDs in Step 1 first'
                }
                className={`px-4 py-1.5 rounded-full font-mono-label text-xs flex items-center gap-1.5 transition-colors ${
                  !schemaConfirmed
                    ? 'opacity-45 cursor-not-allowed text-[#76817B]'
                    : workspaceTab === 'images'
                    ? 'bg-[#13241F] text-white cursor-pointer'
                    : 'text-[#13241F] hover:bg-[#D8DFDB] cursor-pointer'
                }`}
              >
                {!schemaConfirmed ? <Lock className="w-3 h-3" /> : <ImageIcon className="w-3.5 h-3.5" />}
                2. Images &amp; Labels ({active.image_count})
              </button>
              <button
                disabled={!schemaConfirmed}
                onClick={() => schemaConfirmed && setWorkspaceTab('export')}
                title={
                  schemaConfirmed
                    ? 'View class distribution, rename files, and export'
                    : 'Apply your target class IDs in Step 1 first'
                }
                className={`px-4 py-1.5 rounded-full font-mono-label text-xs flex items-center gap-1.5 transition-colors ${
                  !schemaConfirmed
                    ? 'opacity-45 cursor-not-allowed text-[#76817B]'
                    : workspaceTab === 'export'
                    ? 'bg-[#13241F] text-white cursor-pointer'
                    : 'text-[#13241F] hover:bg-[#D8DFDB] cursor-pointer'
                }`}
              >
                {!schemaConfirmed ? <Lock className="w-3 h-3" /> : <BarChart3 className="w-3.5 h-3.5" />}
                3. Export &amp; Stats
              </button>
            </div>
          </div>

          {/* TAB 1: Target-First Schema + Simple Mapping */}
          {workspaceTab === 'classes' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT: Mandatory Step 1 — Define Target Project Classes */}
              <div className="lg:col-span-5 bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-5 shadow-sm space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#E8553D] text-white font-mono-label text-[10px] font-bold">
                        STEP 1 · REQUIRED
                      </span>
                      <h2 className="text-sm font-bold text-[#13241F]">Target Dataset Classes</h2>
                    </div>
                    <p className="text-xs text-[#76817B] mt-1">
                      Define the exact class IDs and names for your <strong>new project</strong> first.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPasteModalOpen(true)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#C4CCC7] bg-white hover:bg-[#E2E7E4] font-mono-label text-[11px] cursor-pointer flex items-center gap-1 shrink-0"
                    title="Paste classes.txt or data.yaml names"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0B7A6F]" />
                    Paste List
                  </button>
                </div>

                {/* Add Target Class Form */}
                <form onSubmit={handleAddTargetClass} className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    placeholder="ID"
                    value={newTargetId}
                    onChange={(e) => setNewTargetId(e.target.value)}
                    className="w-16 bg-white border border-[#C4CCC7] rounded-lg px-2.5 py-2 font-mono-label text-xs"
                    title="Target Class ID"
                    required
                  />
                  <input
                    type="text"
                    placeholder="Class name (e.g., person)"
                    value={newTargetName}
                    onChange={(e) => setNewTargetName(e.target.value)}
                    className="flex-1 min-w-0 bg-white border border-[#C4CCC7] rounded-lg px-3 py-2 text-xs"
                    required
                  />
                  <input
                    type="color"
                    value={newTargetColor}
                    onChange={(e) => setNewTargetColor(e.target.value)}
                    className="w-8 h-8 rounded border border-[#C4CCC7] cursor-pointer bg-white p-0.5 shrink-0"
                    title="Color"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-lg bg-[#0B7A6F] hover:bg-[#096158] text-white font-mono-label text-xs cursor-pointer flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </form>

                {/* Target Classes List */}
                <div className="border border-[#C4CCC7] rounded-lg bg-white divide-y divide-[#E2E7E4] max-h-[420px] overflow-y-auto">
                  {targetClasses.length === 0 ? (
                    <div className="p-6 text-center space-y-1">
                      <p className="text-xs font-bold text-[#13241F]">No target classes defined yet</p>
                      <p className="text-[11px] text-[#76817B]">
                        Add your new project&apos;s class IDs above (e.g. <code className="bg-[#E2E7E4] px-1 rounded">0: person</code>, <code className="bg-[#E2E7E4] px-1 rounded">1: helmet</code>) or click <strong>Paste List</strong>.
                      </p>
                    </div>
                  ) : (
                    targetClasses.map((tc) => (
                      <div key={tc.id} className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="px-2 py-0.5 rounded bg-[#13241F] text-white font-mono-label text-[11px] font-bold">
                            {tc.id}
                          </span>
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ backgroundColor: tc.color }}
                          />
                          <span className="font-medium text-[#13241F] truncate">{tc.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveTargetClass(tc.id)}
                          className="p-1 rounded text-[#76817B] hover:text-[#E8553D] hover:bg-[#E8553D]/10 cursor-pointer"
                          title="Remove target class"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* RIGHT: Step 2 — Map Source Classes -> Target Classes */}
              <div className="lg:col-span-7 bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#13241F] text-white font-mono-label text-[10px] font-bold">
                        STEP 2
                      </span>
                      <h2 className="text-sm font-bold text-[#13241F]">
                        Map Source Classes → Target Classes
                      </h2>
                    </div>
                    <p className="text-xs text-[#76817B] mt-1">
                      Choose which target class each source class maps to. Anything left as <strong>Drop</strong> will be deleted.
                    </p>
                  </div>

                  {targetClasses.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAutoMatchByName}
                        className="px-3 py-1.5 rounded-lg border border-[#0B7A6F] text-[#0B7A6F] hover:bg-[#0B7A6F] hover:text-white font-mono-label text-[11px] cursor-pointer flex items-center gap-1 transition-colors"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        Auto-Match Names
                      </button>
                      <button
                        type="button"
                        onClick={handleDropAll}
                        className="px-3 py-1.5 rounded-lg border border-[#C4CCC7] bg-white hover:bg-[#E2E7E4] font-mono-label text-[11px] cursor-pointer"
                      >
                        Drop All
                      </button>
                    </div>
                  )}
                </div>

                {targetClasses.length === 0 ? (
                  <div className="border border-dashed border-[#C4CCC7] rounded-lg bg-white/60 p-10 text-center space-y-2">
                    <Lock className="w-6 h-6 text-[#76817B] mx-auto" />
                    <p className="text-xs font-bold text-[#13241F]">
                      Define Target Classes in Step 1 First
                    </p>
                    <p className="text-[11px] text-[#76817B] max-w-md mx-auto">
                      Add at least one target class ID on the left to unlock source-to-target mapping, image editing, and export.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto border border-[#C4CCC7] rounded-lg bg-white max-h-[420px] overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#E2E7E4] font-mono-label text-[10px] text-[#76817B] border-b border-[#C4CCC7] sticky top-0">
                          <tr>
                            <th className="px-3.5 py-2.5">SOURCE CLASS</th>
                            <th className="px-3.5 py-2.5">BOXES / IMGS</th>
                            <th className="px-3.5 py-2.5">MAP TO TARGET CLASS</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E7E4]">
                          {active.classes.map((sc) => {
                            const mappedVal = sourceToTarget[sc.id] ?? 'drop';
                            const isDrop = mappedVal === 'drop';
                            return (
                              <tr key={sc.id} className={isDrop ? 'bg-[#E8553D]/5' : 'bg-[#0B7A6F]/5'}>
                                <td className="px-3.5 py-2.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono-label text-[11px] px-1.5 py-0.5 rounded bg-[#E2E7E4] text-[#13241F] font-bold">
                                      {sc.id}
                                    </span>
                                    <span className={`font-medium ${isDrop ? 'line-through text-[#76817B]' : 'text-[#13241F]'}`}>
                                      {sc.name}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-3.5 py-2.5 font-mono-label text-[11px] text-[#76817B] tabular-nums">
                                  {sc.box_count} boxes · {sc.image_count} imgs
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <div className="flex items-center gap-2">
                                    <ArrowRight className="w-3.5 h-3.5 text-[#76817B] shrink-0" />
                                    <TargetClassPicker
                                      value={mappedVal}
                                      targetClasses={targetClasses}
                                      onChange={(val) =>
                                        setSourceToTarget((prev) => ({
                                          ...prev,
                                          [sc.id]: val,
                                        }))
                                      }
                                    />
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#C4CCC7]">
                      <label className="flex items-center gap-2 text-xs font-mono-label cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pruneEmptyOnTransform}
                          onChange={(e) => setPruneEmptyOnTransform(e.target.checked)}
                        />
                        Delete images left with 0 boxes after mapping
                      </label>
                      <button
                        type="button"
                        disabled={busy || targetClasses.length === 0}
                        onClick={handleApplySchemaAndMapping}
                        className="px-5 py-2.5 rounded-lg bg-[#E8553D] hover:bg-[#C83E28] disabled:opacity-45 text-white font-mono-label text-xs cursor-pointer flex items-center gap-1.5 shadow-sm"
                      >
                        <Check className="w-4 h-4" />
                        {busy ? 'Applying...' : 'Apply Target Classes & Unlock Editor'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Image & Label Browser */}
          {workspaceTab === 'images' && schemaConfirmed && (
            <div className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[#13241F]">
                    Images &amp; Labels ({filteredImages.length})
                  </h2>
                  <p className="text-xs text-[#76817B]">
                    Select unwanted images to delete them along with their labels, or click any image to edit/draw boxes for your target classes.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {active.empty_image_count > 0 && (
                    <button
                      onClick={handleDeleteAllEmpty}
                      disabled={busy}
                      className="px-3 py-1.5 rounded-lg border border-[#E8553D] text-[#E8553D] hover:bg-[#E8553D] hover:text-white font-mono-label text-xs cursor-pointer transition-colors"
                    >
                      Delete All Empty ({active.empty_image_count})
                    </button>
                  )}
                  <button
                    onClick={() => {
                      const next = new Set(selectedImageIds);
                      pagedImages.forEach((img) => next.add(img.id));
                      setSelectedImageIds(next);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#C4CCC7] bg-white hover:bg-[#E2E7E4] font-mono-label text-xs cursor-pointer"
                  >
                    Select Page
                  </button>
                  {filteredImages.length > 0 && (
                    <button
                      onClick={() => {
                        const next = new Set(selectedImageIds);
                        filteredImages.forEach((img) => next.add(img.id));
                        setSelectedImageIds(next);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[#C4CCC7] bg-white hover:bg-[#E2E7E4] font-mono-label text-xs cursor-pointer"
                    >
                      Select All Filtered ({filteredImages.length})
                    </button>
                  )}
                  {selectedImageIds.size > 0 && (
                    <>
                      <button
                        onClick={() => setSelectedImageIds(new Set())}
                        className="px-3 py-1.5 rounded-lg border border-[#C4CCC7] bg-white font-mono-label text-xs cursor-pointer"
                      >
                        Clear ({selectedImageIds.size})
                      </button>
                      <button
                        onClick={handleDeleteSelectedImages}
                        disabled={busy}
                        className="px-3.5 py-1.5 rounded-lg bg-[#E8553D] hover:bg-[#C83E28] text-white font-mono-label text-xs cursor-pointer flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Selected ({selectedImageIds.size})
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="w-3.5 h-3.5 text-[#76817B] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Filter by filename..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    className="w-full bg-white border border-[#C4CCC7] rounded-lg pl-8 pr-3 py-1.5 text-xs font-mono-label"
                  />
                </div>

                <select
                  value={classFilter}
                  onChange={(e) => {
                    setClassFilter(e.target.value);
                    setPage(1);
                  }}
                  className="bg-white border border-[#C4CCC7] rounded-lg px-3 py-1.5 text-xs font-mono-label"
                >
                  <option value="all">All Classes</option>
                  <option value="empty">Empty (0 boxes)</option>
                  {active.classes.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      [{c.id}] {c.name} ({c.image_count})
                    </option>
                  ))}
                </select>

                <select
                  value={splitFilter}
                  onChange={(e) => {
                    setSplitFilter(e.target.value);
                    setPage(1);
                  }}
                  className="bg-white border border-[#C4CCC7] rounded-lg px-3 py-1.5 text-xs font-mono-label"
                >
                  <option value="all">All Splits</option>
                  {Object.entries(active.splits).map(([sp, cnt]) => (
                    <option key={sp} value={sp}>
                      {sp} ({cnt})
                    </option>
                  ))}
                </select>
              </div>

              {/* Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {pagedImages.map((img) => {
                  const selected = selectedImageIds.has(img.id);
                  return (
                    <div
                      key={img.id}
                      className={`rounded-lg border bg-white flex flex-col overflow-hidden transition-all ${
                        selected ? 'border-[#E8553D] ring-2 ring-[#E8553D]/30' : 'border-[#C4CCC7] hover:border-[#13241F]/40'
                      }`}
                    >
                      <div
                        onClick={() => openBoxEditor(img)}
                        className="relative aspect-video bg-[#13241F] cursor-pointer overflow-hidden group"
                      >
                        <img
                          src={api.remixImageUrl(active.session_id, img.id)}
                          alt={img.filename}
                          loading="lazy"
                          className="w-full h-full object-contain"
                        />
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          className="absolute inset-0 w-full h-full pointer-events-none"
                        >
                          {img.boxes.map((b, bi) => {
                            const cls = classMap.get(b.class_id);
                            const color = cls?.color || '#E8553D';
                            return (
                              <rect
                                key={bi}
                                x={(b.cx - b.w / 2) * 100}
                                y={(b.cy - b.h / 2) * 100}
                                width={b.w * 100}
                                height={b.h * 100}
                                fill="none"
                                stroke={color}
                                strokeWidth="1.2"
                                vectorEffect="non-scaling-stroke"
                              />
                            );
                          })}
                        </svg>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectImage(img.id);
                          }}
                          className={`absolute top-1.5 left-1.5 w-5 h-5 rounded border flex items-center justify-center cursor-pointer ${
                            selected
                              ? 'bg-[#E8553D] border-[#E8553D] text-white'
                              : 'bg-white/90 border-[#13241F]/40 text-transparent hover:border-[#E8553D]'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <div className="absolute bottom-1.5 right-1.5 rounded bg-[#13241F]/80 text-white px-1.5 py-0.5 font-mono-label text-[10px] opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                          <Pencil className="w-2.5 h-2.5" /> Edit
                        </div>
                      </div>
                      <div className="px-2 py-1.5 flex items-center justify-between gap-1 text-[11px] border-t border-[#E2E7E4]">
                        <span className="truncate font-mono-label text-[#13241F]" title={img.filename}>
                          {img.filename}
                        </span>
                        <span
                          className={`rounded font-mono-label text-[10px] px-1.5 shrink-0 ${
                            img.boxes.length === 0
                              ? 'bg-[#E8553D]/15 text-[#E8553D]'
                              : 'bg-[#E2E7E4] text-[#13241F]'
                          }`}
                        >
                          {img.boxes.length}B
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 rounded-lg border border-[#C4CCC7] bg-white disabled:opacity-40 font-mono-label text-xs cursor-pointer"
                  >
                    Prev
                  </button>
                  <span className="font-mono-label text-xs text-[#76817B]">
                    Page {page} / {totalPages}
                  </span>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1 rounded-lg border border-[#C4CCC7] bg-white disabled:opacity-40 font-mono-label text-xs cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Export & Class Distribution */}
          {workspaceTab === 'export' && schemaConfirmed && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT: Class Distribution & Split Summary */}
              <div className="lg:col-span-7 bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-[#13241F] flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-[#0B7A6F]" />
                      Class Distribution ({active.box_count} Boxes across {active.image_count} Images)
                    </h2>
                    <p className="text-xs text-[#76817B] mt-0.5">
                      Final class counts after remapping, merging, and deletions.
                    </p>
                  </div>
                </div>

                {/* Split Badges */}
                <div className="flex flex-wrap gap-2">
                  {Object.entries(active.splits).map(([sp, cnt]) => (
                    <span
                      key={sp}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#C4CCC7] font-mono-label text-[11px]"
                    >
                      <strong className="uppercase">{sp}:</strong> {cnt} imgs
                    </span>
                  ))}
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-[#C4CCC7] font-mono-label text-[11px]">
                    <strong>EMPTY:</strong> {active.empty_image_count} imgs
                  </span>
                </div>

                {/* Class Distribution Bars */}
                <div className="border border-[#C4CCC7] rounded-lg bg-white divide-y divide-[#E2E7E4] max-h-[460px] overflow-y-auto">
                  {active.classes.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#76817B]">No classes.</div>
                  ) : (
                    active.classes.map((c) => {
                      const pct = active.box_count > 0 ? (c.box_count / active.box_count) * 100 : 0;
                      return (
                        <div key={c.id} className="p-3 space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2">
                              <span className="px-1.5 py-0.5 rounded bg-[#13241F] text-white font-mono-label text-[10px] font-bold">
                                {c.id}
                              </span>
                              <span
                                className="w-3 h-3 rounded-sm shrink-0"
                                style={{ backgroundColor: c.color }}
                              />
                              <span className="font-bold text-[#13241F]">{c.name}</span>
                            </div>
                            <div className="font-mono-label text-[11px] text-[#76817B] tabular-nums">
                              <strong className="text-[#13241F]">{c.box_count}</strong> boxes ({pct.toFixed(1)}%) · {c.image_count} imgs
                            </div>
                          </div>
                          <div className="h-2 w-full bg-[#E2E7E4] rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${Math.max(c.box_count > 0 ? 1.5 : 0, pct)}%`,
                                backgroundColor: c.color,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* RIGHT: Filename Rename Options & Export */}
              <div className="lg:col-span-5 bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-5 shadow-sm space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-[#13241F]">
                    Filename Renaming &amp; Export
                  </h2>
                  <p className="text-xs text-[#76817B] mt-0.5">
                    Image and label files always use the exact same stem (e.g. <code className="bg-[#E2E7E4] px-1 rounded">1.jpg</code> ↔ <code className="bg-[#E2E7E4] px-1 rounded">1.txt</code>).
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="font-mono-label text-[11px] text-[#76817B] block mb-1">
                      RENAME MODE
                    </label>
                    <select
                      value={renameMode}
                      onChange={(e) =>
                        setRenameMode(
                          e.target.value as 'none' | 'prefix' | 'suffix' | 'full' | 'datetime_prefix'
                        )
                      }
                      className="w-full bg-white border border-[#C4CCC7] rounded-lg px-3 py-2 text-xs font-mono-label"
                    >
                      <option value="none">Keep Original Filenames</option>
                      <option value="prefix">Add Prefix (prefix_original)</option>
                      <option value="suffix">Add Suffix (original_suffix)</option>
                      <option value="full">Full Sequential Rename (1, 2, 3... or name_1)</option>
                      <option value="datetime_prefix">Date &amp; Time Prefix (YYYYMMDD_HHMM_original)</option>
                    </select>
                  </div>

                  {(renameMode === 'prefix' || renameMode === 'suffix' || renameMode === 'full') && (
                    <div>
                      <label className="font-mono-label text-[11px] text-[#76817B] block mb-1">
                        {renameMode === 'prefix'
                          ? 'PREFIX TEXT'
                          : renameMode === 'suffix'
                          ? 'SUFFIX TEXT'
                          : 'BASE NAME (OPTIONAL — LEAVE EMPTY FOR 1, 2, 3...)'}
                      </label>
                      <input
                        type="text"
                        placeholder={
                          renameMode === 'full'
                            ? 'e.g., helmet (or empty for 1.jpg, 2.jpg)'
                            : 'e.g., project_b'
                        }
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="w-full bg-white border border-[#C4CCC7] rounded-lg px-3 py-2 text-xs font-mono-label"
                      />
                    </div>
                  )}

                  {renameMode !== 'datetime_prefix' && (
                    <label className="flex items-center gap-2 text-xs font-mono-label cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={addDatetimePrefix}
                        onChange={(e) => setAddDatetimePrefix(e.target.checked)}
                      />
                      Prepend Date &amp; Time in minutes ({previewDatetime}_)
                    </label>
                  )}

                  {/* Live Paired Preview */}
                  <div className="p-3 rounded-lg bg-white border border-[#C4CCC7] space-y-1">
                    <div className="font-mono-label text-[10px] text-[#76817B]">
                      PAIRED FILENAME PREVIEW
                    </div>
                    <div className="font-mono-label text-xs text-[#13241F]">
                      Image: <strong className="text-[#0B7A6F]">{previewStem}.jpg</strong>
                    </div>
                    <div className="font-mono-label text-xs text-[#13241F]">
                      Label: <strong className="text-[#E8553D]">{previewStem}.txt</strong>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#C4CCC7] space-y-3">
                  <a
                    href={api.exportRemixZipUrl(
                      active.session_id,
                      renameMode,
                      renameValue,
                      addDatetimePrefix
                    )}
                    className="w-full py-2.5 rounded-lg bg-[#0B7A6F] hover:bg-[#096158] text-white font-mono-label text-xs flex items-center justify-center gap-2 shadow-sm transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    Download Remixed YOLO .ZIP
                  </a>

                  <form onSubmit={handleExportFolder} className="pt-3 border-t border-[#C4CCC7] space-y-2.5">
                    <div className="font-mono-label text-[11px] font-bold text-[#13241F]">
                      OR EXPORT TO LOCAL FOLDER
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        placeholder="/path/to/new_dataset_output"
                        value={exportFolderPath}
                        onChange={(e) => setExportFolderPath(e.target.value)}
                        className="flex-1 min-w-0 bg-white border border-[#C4CCC7] rounded-lg px-3 py-2 text-xs font-mono-label"
                      />
                      <button
                        type="button"
                        onClick={() => openFolderBrowser('export')}
                        className="px-3.5 py-2 rounded-lg border border-[#13241F] bg-white hover:bg-[#E2E7E4] text-[#13241F] font-mono-label text-xs cursor-pointer flex items-center gap-1.5 shrink-0"
                      >
                        <Folder className="w-3.5 h-3.5 text-[#E8553D]" />
                        Browse...
                      </button>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-mono-label cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exportOverwrite}
                        onChange={(e) => setExportOverwrite(e.target.checked)}
                      />
                      Allow writing into non-empty folder
                    </label>
                    <button
                      type="submit"
                      disabled={busy || !exportFolderPath.trim()}
                      className="w-full py-2.5 rounded-lg bg-[#13241F] hover:bg-[#1f3a32] disabled:opacity-45 text-white font-mono-label text-xs cursor-pointer flex items-center justify-center gap-2 shadow-sm transition-colors"
                    >
                      <FolderOutput className="w-4 h-4" />
                      {busy ? 'Exporting...' : 'Export to Local Folder'}
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Paste Target Classes Modal */}
      {pasteModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#13241F]/75 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleParsePasteClasses}
            className="w-full max-w-md bg-[#EEF2EF] border border-[#13241F] rounded-xl overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-3 bg-[#E2E7E4] border-b border-[#C4CCC7] flex items-center justify-between">
              <span className="font-bold text-sm">Paste Target Classes</span>
              <button type="button" onClick={() => setPasteModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-xs text-[#76817B]">
                Paste one class per line (like <code className="bg-[#E2E7E4] px-1">classes.txt</code> or <code className="bg-[#E2E7E4] px-1">0: person</code>):
              </p>
              <textarea
                rows={7}
                required
                placeholder={'0: person\n1: helmet\n2: car'}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                className="w-full bg-white border border-[#C4CCC7] rounded-lg p-3 text-xs font-mono-label"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPasteModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-[#76817B] font-mono-label text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[#0B7A6F] text-white font-mono-label text-xs cursor-pointer"
                >
                  Load Target Classes
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Visual Local Folder Browser Modal */}
      {browserOpen && (
        <div className="fixed inset-0 z-50 bg-[#13241F]/75 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#EEF2EF] border border-[#13241F] rounded-xl overflow-hidden shadow-2xl flex flex-col max-h-[82vh]">
            <div className="px-5 py-3.5 bg-[#E2E7E4] border-b border-[#C4CCC7] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-[#E8553D]" />
                <span className="font-bold text-sm text-[#13241F]">Select YOLO Dataset Folder</span>
              </div>
              <button onClick={() => setBrowserOpen(false)} className="cursor-pointer p-1 hover:bg-[#D8DFDB] rounded">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-2.5 bg-white border-b border-[#C4CCC7] flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!browserParent || browserLoading}
                onClick={() => browserParent && loadBrowserDir(browserParent)}
                className="px-2.5 py-1 rounded border border-[#C4CCC7] bg-[#EEF2EF] hover:bg-[#E2E7E4] disabled:opacity-40 font-mono-label text-xs cursor-pointer flex items-center gap-1"
              >
                <ArrowUp className="w-3.5 h-3.5" /> Up
              </button>
              <button
                type="button"
                disabled={browserLoading}
                onClick={() => loadBrowserDir(undefined)}
                className="px-2.5 py-1 rounded border border-[#C4CCC7] bg-[#EEF2EF] hover:bg-[#E2E7E4] font-mono-label text-xs cursor-pointer"
              >
                Home
              </button>
              <button
                type="button"
                disabled={browserLoading}
                onClick={() => loadBrowserDir('/media')}
                className="px-2.5 py-1 rounded border border-[#C4CCC7] bg-[#EEF2EF] hover:bg-[#E2E7E4] font-mono-label text-xs cursor-pointer"
              >
                Drives (/media)
              </button>
              <div className="flex-1 min-w-[160px] font-mono-label text-xs text-[#13241F] truncate bg-[#EEF2EF] px-2.5 py-1 rounded border border-[#C4CCC7]">
                {browserPath}
              </div>
              {browserIsYolo && (
                <span className="px-2 py-0.5 rounded-full bg-[#0B7A6F]/15 text-[#0B7A6F] font-mono-label text-[10px] font-bold shrink-0">
                  YOLO DETECTED
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1 bg-white">
              {browserLoading ? (
                <p className="text-xs font-mono-label text-[#76817B] py-8 text-center">Loading folders...</p>
              ) : browserFolders.length === 0 ? (
                <p className="text-xs font-mono-label text-[#76817B] py-8 text-center">No subfolders here.</p>
              ) : (
                browserFolders.map((f) => (
                  <div
                    key={f.path}
                    onClick={() => loadBrowserDir(f.path)}
                    className="px-3 py-2 rounded-lg border border-transparent hover:border-[#C4CCC7] hover:bg-[#EEF2EF] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Folder className={`w-4 h-4 shrink-0 ${f.is_yolo_dataset ? 'text-[#0B7A6F]' : 'text-[#76817B]'}`} />
                      <span className="text-xs font-medium text-[#13241F] truncate">{f.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {f.is_yolo_dataset && (
                        <span className="px-2 py-0.5 rounded-full bg-[#0B7A6F]/15 text-[#0B7A6F] font-mono-label text-[10px] font-bold">
                          YOLO
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setBrowserOpen(false);
                          if (browserMode === 'export') {
                            setExportFolderPath(f.path);
                          } else {
                            setFolderPath(f.path);
                            loadFolderByPath(f.path);
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-[#E8553D] hover:bg-[#C83E28] text-white font-mono-label text-[10px] cursor-pointer"
                      >
                        {browserMode === 'export' ? 'Select' : 'Load'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="px-4 py-3 bg-[#E2E7E4] border-t border-[#C4CCC7] space-y-2.5">
              {browserMode === 'export' && (
                <form onSubmit={handleCreateSubfolder} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Create new subfolder here (e.g., dec_10_output)"
                    value={newSubfolderName}
                    onChange={(e) => setNewSubfolderName(e.target.value)}
                    className="flex-1 bg-white border border-[#C4CCC7] rounded-lg px-3 py-1.5 text-xs font-mono-label"
                  />
                  <button
                    type="submit"
                    disabled={browserLoading || !newSubfolderName.trim()}
                    className="px-3 py-1.5 rounded-lg bg-[#0B7A6F] hover:bg-[#096158] disabled:opacity-45 text-white font-mono-label text-xs cursor-pointer flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Folder
                  </button>
                </form>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#76817B]">
                  Click a folder to open it, or click <strong>{browserMode === 'export' ? 'Select' : 'Load'}</strong> / <strong>Select Current Folder</strong>.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBrowserOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-[#76817B] font-mono-label text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBrowserOpen(false);
                      if (browserMode === 'export') {
                        setExportFolderPath(browserPath);
                      } else {
                        setFolderPath(browserPath);
                        loadFolderByPath(browserPath);
                      }
                    }}
                    className="px-4 py-1.5 rounded-lg bg-[#E8553D] hover:bg-[#C83E28] text-white font-mono-label text-xs cursor-pointer"
                  >
                    Select Current Folder
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Box Editor Modal */}
      {editingImage && active && (
        <div className="fixed inset-0 z-50 bg-[#13241F]/80 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-[#EEF2EF] border border-[#13241F] rounded-xl overflow-hidden w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl">
            <div className="px-4 py-3 bg-[#E2E7E4] border-b border-[#C4CCC7] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-[#E8553D]" />
                <span className="font-bold text-sm">{editingImage.filename}</span>
                <span className="font-mono-label text-[11px] text-[#76817B]">
                  ({editBoxes.length} boxes)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono-label text-[11px] text-[#76817B]">DRAW CLASS:</span>
                <select
                  value={drawClassId}
                  onChange={(e) => setDrawClassId(Number(e.target.value))}
                  className="bg-white border border-[#C4CCC7] rounded px-2.5 py-1 font-mono-label text-xs"
                >
                  {active.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.id}] {c.name}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleDeleteEditingImage}
                  disabled={busy}
                  className="px-2.5 py-1 rounded border border-[#E8553D] text-[#E8553D] hover:bg-[#E8553D] hover:text-white font-mono-label text-xs cursor-pointer flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Image
                </button>
                <button
                  onClick={() => setEditingImage(null)}
                  className="p-1 hover:bg-[#D8DFDB] rounded cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-4 min-h-0">
              <div className="lg:col-span-3 bg-[#13241F] flex items-center justify-center p-4 overflow-auto">
                <div
                  ref={canvasWrapRef}
                  onMouseDown={handleCanvasMouseDown}
                  onMouseMove={handleCanvasMouseMove}
                  onMouseUp={handleCanvasMouseUp}
                  onMouseLeave={handleCanvasMouseUp}
                  className="relative inline-block select-none cursor-crosshair max-w-full max-h-[68vh]"
                >
                  <img
                    src={api.remixImageUrl(active.session_id, editingImage.id)}
                    alt={editingImage.filename}
                    draggable={false}
                    className="max-w-full max-h-[68vh] block pointer-events-none"
                  />
                  {editBoxes.map((b, idx) => {
                    const cls = classMap.get(b.class_id);
                    const color = cls?.color || '#E8553D';
                    const isSel = selectedBoxIdx === idx;
                    return (
                      <div
                        key={idx}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          setSelectedBoxIdx(idx);
                        }}
                        style={{
                          left: `${(b.cx - b.w / 2) * 100}%`,
                          top: `${(b.cy - b.h / 2) * 100}%`,
                          width: `${b.w * 100}%`,
                          height: `${b.h * 100}%`,
                          borderColor: color,
                          backgroundColor: isSel ? `${color}33` : `${color}14`,
                        }}
                        className={`absolute border-2 cursor-pointer ${
                          isSel ? 'ring-2 ring-white' : ''
                        }`}
                      >
                        <span
                          style={{ backgroundColor: color }}
                          className="absolute -top-5 left-0 text-white font-mono-label text-[10px] px-1 whitespace-nowrap"
                        >
                          [{b.class_id}] {cls?.name || `class_${b.class_id}`}
                        </span>
                      </div>
                    );
                  })}
                  {drawingRect && (
                    <div
                      style={{
                        left: `${drawingRect.x * 100}%`,
                        top: `${drawingRect.y * 100}%`,
                        width: `${drawingRect.w * 100}%`,
                        height: `${drawingRect.h * 100}%`,
                        borderColor: classMap.get(drawClassId)?.color || '#E8553D',
                      }}
                      className="absolute border-2 border-dashed bg-white/10 pointer-events-none"
                    />
                  )}
                </div>
              </div>

              <div className="bg-[#EEF2EF] border-l border-[#C4CCC7] p-3 flex flex-col min-h-0">
                <div className="font-mono-label text-[11px] font-bold text-[#13241F] mb-2">
                  BOXES ON IMAGE
                </div>
                <p className="text-[11px] text-[#76817B] mb-2">
                  Drag on the image to draw a new box with the selected class.
                </p>
                <div className="flex-1 overflow-y-auto space-y-1.5">
                  {editBoxes.length === 0 ? (
                    <p className="text-xs text-[#76817B] py-4 text-center">No boxes.</p>
                  ) : (
                    editBoxes.map((b, idx) => (
                      <div
                        key={idx}
                        onClick={() => setSelectedBoxIdx(idx)}
                        className={`p-2 rounded border text-xs flex items-center justify-between gap-1.5 cursor-pointer ${
                          selectedBoxIdx === idx
                            ? 'bg-white border-[#E8553D]'
                            : 'bg-[#E2E7E4] border-[#C4CCC7]'
                        }`}
                      >
                        <select
                          value={b.class_id}
                          onChange={(e) => {
                            const cid = Number(e.target.value);
                            setEditBoxes((prev) =>
                              prev.map((bx, i) => (i === idx ? { ...bx, class_id: cid } : bx))
                            );
                          }}
                          className="flex-1 min-w-0 bg-white border border-[#C4CCC7] rounded px-1.5 py-1 font-mono-label text-[11px]"
                        >
                          {active.classes.map((c) => (
                            <option key={c.id} value={c.id}>
                              [{c.id}] {c.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditBoxes((prev) => prev.filter((_, i) => i !== idx));
                            setSelectedBoxIdx(null);
                          }}
                          className="p-1 text-[#76817B] hover:text-[#E8553D] cursor-pointer"
                          title="Delete box"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
                <div className="pt-3 border-t border-[#C4CCC7] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingImage(null)}
                    className="px-3 py-1.5 rounded-lg border border-[#76817B] font-mono-label text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveEditedBoxes}
                    className="px-3 py-1.5 rounded-lg bg-[#0B7A6F] hover:bg-[#096158] text-white font-mono-label text-xs cursor-pointer"
                  >
                    Save Boxes
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
