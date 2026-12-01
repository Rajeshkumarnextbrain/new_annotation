import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Download,
  FolderInput,
  History,
  Loader2,
  PieChart,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Split,
  Trash2,
} from 'lucide-react';
import type {
  AnalyticsData,
  DatasetVersion,
  SampleFrameInfo,
  VersionClassSplitStat,
  VersionsListResponse,
} from '../types';
import { api } from '../api/client';
import { ConfirmModal } from './ConfirmModal';

interface Props {
  projectId: number;
  projectName?: string;
  username?: string;
  onRefreshProject: () => void;
}

type SubTab = 'versions' | 'analytics' | 'import';

const ClassSplitGraph: React.FC<{ items: VersionClassSplitStat[] }> = ({ items }) => {
  const [hovered, setHovered] = useState<VersionClassSplitStat | null>(null);

  if (items.length === 0) {
    return (
      <p className="font-mono-label text-[11px] text-[#76817B]">
        No bounding boxes in this set.
      </p>
    );
  }

  const hasUnassigned = items.some((c) => c.unassigned > 0);
  const series: { key: 'train' | 'test' | 'val' | 'unassigned'; label: string; color: string }[] = [
    { key: 'train', label: 'Train', color: '#0B7A6F' },
    { key: 'test', label: 'Test', color: '#E8553D' },
    { key: 'val', label: 'Val', color: '#F59E0B' },
    ...(hasUnassigned ? [{ key: 'unassigned' as const, label: 'Unassigned', color: '#9AA59F' }] : []),
  ];

  const maxVal = Math.max(
    1,
    ...items.flatMap((c) => series.map((s) => c[s.key]))
  );
  const groupSlot = hasUnassigned ? 76 : 64;
  const chartW = Math.max(520, items.length * groupSlot + 60);
  const chartH = 230;
  const padL = 46;
  const padR = 16;
  const padT = 24;
  const padB = 76;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const slotW = plotW / Math.max(1, items.length);
  const innerGap = 2;
  const barW = Math.min(16, Math.max(8, (slotW - 14 - innerGap * (series.length - 1)) / series.length));
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono-label text-[11px]">
        <div className="flex flex-wrap items-center gap-3 text-[#13241F]">
          {series.map((s) => (
            <span key={s.key} className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 inline-block" style={{ backgroundColor: s.color }} /> {s.label}
            </span>
          ))}
        </div>
        {hovered && (
          <span className="bg-[#13241F] text-white px-2 py-0.5">
            {hovered.name}: {hovered.total} (T:{hovered.train} · Te:{hovered.test} · V:{hovered.val}
            {hovered.unassigned > 0 ? ` · U:${hovered.unassigned}` : ''})
          </span>
        )}
      </div>

      <div className="bg-[#EEF2EF]/50 border border-[#E2E7E4] p-2 overflow-x-auto">
        <svg width={chartW} height={chartH} viewBox={`0 0 ${chartW} ${chartH}`} className="block">
          {ticks.map((t) => {
            const y = padT + plotH * (1 - t);
            const val = Math.round(maxVal * t);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#E2E7E4" strokeWidth={1} />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#76817B"
                  fontSize={10}
                  fontFamily="Space Mono, monospace"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {items.map((c, i) => {
            const groupTotalW = series.length * barW + (series.length - 1) * innerGap;
            const startX = padL + i * slotW + (slotW - groupTotalW) / 2;
            const labelX = padL + i * slotW + slotW / 2;
            const labelY = padT + plotH + 12;

            return (
              <g
                key={c.class_id}
                onMouseEnter={() => setHovered(c)}
                onMouseLeave={() => setHovered(null)}
                className="cursor-pointer"
              >
                {series.map((s, si) => {
                  const val = c[s.key];
                  const h = maxVal > 0 ? (val / maxVal) * plotH : 0;
                  const bx = startX + si * (barW + innerGap);
                  const by = padT + plotH - h;
                  return (
                    <g key={s.key}>
                      <rect
                        x={bx}
                        y={val > 0 ? Math.min(by, padT + plotH - 2) : padT + plotH - 1}
                        width={barW}
                        height={val > 0 ? Math.max(2, h) : 1}
                        fill={s.color}
                        opacity={val > 0 ? 0.95 : 0.2}
                      />
                      {val > 0 && (
                        <text
                          x={bx + barW / 2}
                          y={Math.min(by, padT + plotH - 2) - 4}
                          textAnchor="middle"
                          fill="#13241F"
                          fontSize={8}
                          fontWeight="bold"
                          fontFamily="Space Mono, monospace"
                        >
                          {val}
                        </text>
                      )}
                    </g>
                  );
                })}
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor="end"
                  transform={`rotate(-35 ${labelX} ${labelY})`}
                  fill="#13241F"
                  fontSize={10}
                  fontFamily="Space Mono, monospace"
                >
                  {c.name.length > 14 ? `${c.name.slice(0, 13)}…` : c.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap gap-1.5 font-mono-label text-[10px]">
        {items.map((c) => (
          <div
            key={c.class_id}
            className="bg-[#EEF2EF] border border-[#C4CCC7] px-2 py-1 flex items-center gap-1.5 tabular-nums"
          >
            <span className="w-2 h-2 inline-block shrink-0" style={{ backgroundColor: c.color }} />
            <span className="font-sans font-semibold text-[#13241F]">{c.name}:</span>
            <span className="text-[#0B7A6F]">T {c.train}</span>
            <span className="text-[#76817B]">·</span>
            <span className="text-[#E8553D]">Te {c.test}</span>
            <span className="text-[#76817B]">·</span>
            <span className="text-amber-700">V {c.val}</span>
            {c.unassigned > 0 && (
              <>
                <span className="text-[#76817B]">·</span>
                <span className="text-[#76817B]">U {c.unassigned}</span>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const AnalyticsSplitView: React.FC<Props> = ({
  projectId,
  projectName = 'project',
  username = '',
  onRefreshProject,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('versions');
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [importingYolo, setImportingYolo] = useState(false);

  // Split state
  const [trainRatio, setTrainRatio] = useState(70);
  const [valRatio, setValRatio] = useState(20);
  const [testRatio, setTestRatio] = useState(10);
  const [stratified, setStratified] = useState(true);
  const [videoAware, setVideoAware] = useState(true);
  const [perVideoSequential, setPerVideoSequential] = useState(true);
  const [includeUnannotated, setIncludeUnannotated] = useState(false);
  const [splitTarget, setSplitTarget] = useState<string>('full');
  const [showAdvancedSplit, setShowAdvancedSplit] = useState(false);
  const [splitMsg, setSplitMsg] = useState('');

  // Versioning & export state
  const [versionsData, setVersionsData] = useState<VersionsListResponse | null>(null);
  const [versionName, setVersionName] = useState('');
  const [versionDesc, setVersionDesc] = useState('');
  const [creatingVersion, setCreatingVersion] = useState(false);
  const [versionMsg, setVersionMsg] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DatasetVersion | null>(null);
  const [expandedVersions, setExpandedVersions] = useState<Record<number, boolean>>({});
  const [showUnsavedClasses, setShowUnsavedClasses] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [splitAlertMsg, setSplitAlertMsg] = useState<string | null>(null);

  // Export file naming
  const [renameMode, setRenameMode] = useState<'none' | 'prefix' | 'suffix' | 'full'>('none');
  const [renameValue, setRenameValue] = useState('');

  // Analytics state
  const [hideEmptyClasses, setHideEmptyClasses] = useState(false);
  const [hoveredClass, setHoveredClass] = useState<{
    name: string;
    count: number;
    color: string;
  } | null>(null);

  // Import state
  const [imagesDir, setImagesDir] = useState('');
  const [labelsDir, setLabelsDir] = useState('');
  const [classesFile, setClassesFile] = useState('');
  const [importMsg, setImportMsg] = useState('');

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const [data, verData] = await Promise.all([
        api.getAnalytics(projectId),
        api.listVersions(projectId),
      ]);
      setAnalytics(data);
      setVersionsData(verData);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [projectId]);

  const handleSplit = async () => {
    setSplitMsg('');
    setSplitting(true);
    const preserve = splitTarget !== 'full';
    const preserveVerId = splitTarget.startsWith('version:') ? Number(splitTarget.split(':')[1]) : null;
    try {
      const res = await api.splitDataset(projectId, {
        train_ratio: trainRatio / 100,
        val_ratio: valRatio / 100,
        test_ratio: testRatio / 100,
        stratified,
        video_aware: videoAware,
        per_video_sequential: perVideoSequential,
        include_unannotated: includeUnannotated,
        preserve_existing_splits: preserve,
        preserve_version_id: preserveVerId,
      });
      const preservedNote =
        preserve && res.preserved_frames !== undefined
          ? ` (${res.preserved_frames} preserved, ${res.newly_split_frames ?? 0} newly split)`
          : '';
      setSplitMsg(
        `Split ${res.total_frames} frames${preservedNote} → Train: ${res.splits.train || 0}, Test: ${
          res.splits.test || 0
        }, Val: ${res.splits.val || 0}`
      );
      loadAnalytics();
    } catch (err: any) {
      setSplitMsg(`Error: ${err.message}`);
    } finally {
      setSplitting(false);
    }
  };

  const handleCreateVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    setVersionMsg('');
    setCreatingVersion(true);
    try {
      const created = await api.createVersion(projectId, {
        version_name: versionName.trim() || undefined,
        description: versionDesc.trim(),
        created_by: username.trim(),
        include_unannotated: includeUnannotated,
      });
      setVersionName('');
      setVersionDesc('');
      setVersionMsg(`Saved ${created.version_name} (${created.frame_count} frames, ${created.box_count} boxes)`);
      loadAnalytics();
      onRefreshProject();
    } catch (err: any) {
      setVersionMsg(`Error: ${err.message}`);
    } finally {
      setCreatingVersion(false);
    }
  };

  const handleConfirmDeleteVersion = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteVersion(projectId, deleteTarget.id);
      setVersionMsg(`Deleted version ${deleteTarget.version_name}`);
      setDeleteTarget(null);
      loadAnalytics();
      onRefreshProject();
    } catch (err: any) {
      setVersionMsg(`Error: ${err.message}`);
      setDeleteTarget(null);
    }
  };

  const handleDownloadZip = async (key: string, url: string, fallbackName: string) => {
    if (downloadingKey) return;
    setDownloadingKey(key);
    try {
      const res = await fetch(url);
      if (!res.ok) {
        let msg = `Download failed (${res.status})`;
        try {
          const errJson = await res.json();
          if (errJson?.detail) msg = errJson.detail;
        } catch {
          const text = await res.text();
          if (text) msg = text;
        }
        throw new Error(msg);
      }
      const disp = res.headers.get('Content-Disposition') || '';
      const match = disp.match(/filename="([^"]+)"/);
      const filename = match ? match[1] : fallbackName;
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
    } catch (err: any) {
      setSplitAlertMsg(err.message);
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleExportLive = () => {
    const unsplitCount = includeUnannotated
      ? analytics?.split_distribution.unassigned || 0
      : analytics?.unsplit_annotated_frames || 0;
    if (unsplitCount > 0) {
      setSplitAlertMsg(
        `Cannot export yet: ${unsplitCount} frame(s) do not have a Train / Test / Val split. Please run "Apply Split" in Step 1 first.`
      );
      return;
    }
    handleDownloadZip(
      'workspace',
      api.exportYoloUrl(projectId, renameMode, renameValue, includeUnannotated, username),
      `${projectName}_yolo.zip`
    );
  };

  const handleYoloImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportMsg('');
    setImportingYolo(true);
    try {
      const res = await api.importYoloFolder(projectId, {
        images_dir: imagesDir.trim(),
        labels_dir: labelsDir.trim(),
        classes_file: classesFile.trim() || undefined,
      });
      setImportMsg(
        `Imported ${res.imported_frames} frames & ${res.imported_annotations} boxes!`
      );
      setImagesDir('');
      setLabelsDir('');
      loadAnalytics();
      onRefreshProject();
    } catch (err: any) {
      setImportMsg(`Error: ${err.message}`);
    } finally {
      setImportingYolo(false);
    }
  };

  const maxClassCount = Math.max(
    1,
    ...(analytics?.class_distribution.map((c) => c.count) || [1])
  );
  const maxHeat = Math.max(
    1,
    ...(analytics?.heatmap.flat() || [1])
  );

  const formatExportFilename = (sample?: SampleFrameInfo | null, ownerOverride?: string) => {
    const owner = (ownerOverride || username).trim();
    const userPref = owner
      ? `${owner.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^_+|_+$/g, '')}_`
      : '';
    const safeProj = projectName.replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanVal = renameValue.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    const origName = sample?.filename || 'frame_000000.jpg';
    const dot = origName.lastIndexOf('.');
    const origStem = dot > 0 ? origName.slice(0, dot) : origName;
    const suf = dot > 0 ? origName.slice(dot) : '.jpg';
    const seqId = sample?.sequence_id ?? 1;
    const frameId = sample?.id ?? 1;

    if (renameMode === 'prefix' && cleanVal) {
      return `${cleanVal}s${seqId}_${origStem}${suf}`;
    }
    if (renameMode === 'suffix' && cleanVal) {
      return `s${seqId}_${origStem}${cleanVal}${suf}`;
    }
    if (renameMode === 'full') {
      return `${cleanVal || 'frame'}_000001${suf}`;
    }
    return `${userPref}${safeProj}_p${projectId}_s${seqId}_f${frameId}_${origName}`;
  };

  const namingPreview = formatExportFilename();

  return (
    <div className="max-w-5xl w-full mx-auto p-6 space-y-4">
      {/* Compact Header + Stats Strip */}
      <div className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl px-5 py-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 flex-wrap">
            <h2 className="text-base font-bold text-[#13241F] flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#E8553D]" />
              Dataset &amp; Export
            </h2>
            {analytics && (
              <div className="flex flex-wrap items-center gap-2 font-mono-label text-[11px] tabular-nums">
                <span className="px-2 py-0.5 bg-white border border-[#C4CCC7] text-[#13241F]">
                  {analytics.annotated_frames}/{analytics.total_frames} Annotated
                </span>
                <span className="px-2 py-0.5 bg-white border border-[#C4CCC7] text-[#13241F]">
                  {analytics.total_annotations} Boxes
                </span>
                <span className="px-2 py-0.5 bg-white border border-[#C4CCC7] text-[#76817B]">
                  T:{analytics.split_distribution.train || 0} · Te:{analytics.split_distribution.test || 0} · V:{analytics.split_distribution.val || 0}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadAnalytics}
              className="border border-[#76817B] text-[#13241F] hover:bg-[#13241F] hover:text-white px-3 py-1.5 font-mono-label text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              disabled={downloadingKey !== null}
              onClick={handleExportLive}
              className="bg-[#E8553D] hover:bg-[#C83E28] disabled:opacity-60 text-white font-mono-label px-4 py-1.5 text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {downloadingKey === 'workspace' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Preparing ZIP...
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  Export Live (.zip)
                </>
              )}
            </button>
          </div>
        </div>

        {/* Clean 3-Tab Switcher */}
        <div className="flex items-center gap-1 border-t border-[#C4CCC7] pt-3">
          {(
            [
              { id: 'versions', label: '1. Split & Versions', icon: History },
              { id: 'analytics', label: '2. Analytics', icon: PieChart },
              { id: 'import', label: '3. Import YOLO', icon: FolderInput },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id)}
                className={`px-3.5 py-1.5 font-mono-label text-xs flex items-center gap-1.5 cursor-pointer transition-colors border ${
                  active
                    ? 'bg-[#13241F] text-white border-[#13241F]'
                    : 'bg-white text-[#13241F] border-[#C4CCC7] hover:bg-[#D8DFDB]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: SPLIT & VERSIONS (Main Simple Workflow) */}
      {subTab === 'versions' && (
        <div className="space-y-4">
          {/* Step 1: Split Dataset */}
          <div className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-[#13241F] flex items-center gap-2">
                <Split className="w-4 h-4 text-[#0B7A6F]" />
                Step 1: Train / Test / Val Split
              </h3>
              <button
                type="button"
                onClick={() => setShowAdvancedSplit((v) => !v)}
                className="font-mono-label text-[11px] text-[#76817B] hover:text-[#13241F] flex items-center gap-1 cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                {showAdvancedSplit ? 'Hide options' : 'More options'}
              </button>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div className="w-24 font-mono-label text-xs">
                <label className="text-[#76817B] block mb-1">TRAIN %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={trainRatio}
                  onChange={(e) => setTrainRatio(Number(e.target.value))}
                  className="w-full bg-white border border-[#C4CCC7] px-2.5 py-1.5 text-[#13241F] tabular-nums"
                />
              </div>
              <div className="w-24 font-mono-label text-xs">
                <label className="text-[#76817B] block mb-1">TEST %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={testRatio}
                  onChange={(e) => setTestRatio(Number(e.target.value))}
                  className="w-full bg-white border border-[#C4CCC7] px-2.5 py-1.5 text-[#13241F] tabular-nums"
                />
              </div>
              <div className="w-24 font-mono-label text-xs">
                <label className="text-[#76817B] block mb-1">VAL %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={valRatio}
                  onChange={(e) => setValRatio(Number(e.target.value))}
                  className="w-full bg-white border border-[#C4CCC7] px-2.5 py-1.5 text-[#13241F] tabular-nums"
                />
              </div>

              <div className="font-mono-label text-xs min-w-[220px]">
                <label className="text-[#76817B] block mb-1">SPLIT TARGET</label>
                <select
                  value={splitTarget}
                  onChange={(e) => setSplitTarget(e.target.value)}
                  className="w-full bg-white border border-[#C4CCC7] px-2.5 py-1.5 text-[#13241F] cursor-pointer"
                >
                  <option value="full">Full Dataset (re-split all)</option>
                  <option value="unsaved">
                    New / Unsaved Only
                    {versionsData && versionsData.versions.length > 0
                      ? ` (keep ${versionsData.versions[0].version_name})`
                      : ' (keep existing splits)'}
                  </option>
                  {versionsData?.versions.map((v) => (
                    <option key={v.id} value={`version:${v.id}`}>
                      Keep {v.version_name} ({v.frame_count}f) &amp; split newer
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={handleSplit}
                disabled={splitting}
                className="ml-auto bg-[#13241F] hover:bg-[#0B7A6F] disabled:opacity-50 text-white font-mono-label px-4 py-1.5 text-xs cursor-pointer transition-colors"
              >
                {splitting ? 'Splitting...' : 'Apply Split'}
              </button>
            </div>

            {showAdvancedSplit && (
              <div className="pt-2 border-t border-[#C4CCC7] flex flex-wrap gap-4 text-xs text-[#13241F]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={perVideoSequential}
                    onChange={(e) => setPerVideoSequential(e.target.checked)}
                    className="accent-[#0B7A6F]"
                  />
                  Per-Video Sequential (non-random)
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeUnannotated}
                    onChange={(e) => setIncludeUnannotated(e.target.checked)}
                    className="accent-[#E8553D]"
                  />
                  Include unannotated frames (0 boxes)
                </label>
                {!perVideoSequential && (
                  <>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={stratified}
                        onChange={(e) => setStratified(e.target.checked)}
                        className="accent-[#0B7A6F]"
                      />
                      Class-Stratified
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={videoAware}
                        onChange={(e) => setVideoAware(e.target.checked)}
                        className="accent-[#0B7A6F]"
                      />
                      Group by Video
                    </label>
                  </>
                )}
              </div>
            )}

            {splitMsg && <p className="font-mono-label text-xs text-[#0B7A6F]">{splitMsg}</p>}
          </div>

          {/* Step 2: Save Snapshot & Download Versions */}
          <div className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#0B7A6F]" />
                <h3 className="font-bold text-sm text-[#13241F]">
                  Step 2: Save Version &amp; Download
                </h3>
                {versionsData && (
                  <span className="font-mono-label text-[11px]">
                    {versionsData.versions.length === 0 ? (
                      <span className="text-[#76817B]">
                        ({versionsData.workspace_frames} annotated frames ready)
                      </span>
                    ) : versionsData.workspace_diff.added_frames === 0 &&
                      versionsData.workspace_diff.modified_frames === 0 &&
                      versionsData.workspace_diff.removed_frames === 0 ? (
                      <span className="px-2 py-0.5 bg-[#0B7A6F]/15 text-[#0B7A6F] border border-[#0B7A6F]/30">
                        Up to date with {versionsData.versions[0].version_name}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 bg-[#E8553D]/15 text-[#E8553D] border border-[#E8553D]/30">
                        +{versionsData.workspace_diff.added_frames} new / ~{versionsData.workspace_diff.modified_frames} modified since {versionsData.versions[0].version_name}
                      </span>
                    )}
                  </span>
                )}
              </div>
            </div>

            <div className="bg-white border border-[#C4CCC7] rounded-lg px-3 py-2.5 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-label font-bold text-[#13241F]">FILE NAMING:</span>
                  <select
                    value={renameMode}
                    onChange={(e) => setRenameMode(e.target.value as 'none' | 'prefix' | 'suffix' | 'full')}
                    className="bg-[#EEF2EF] border border-[#C4CCC7] px-2 py-1 font-mono-label text-[#13241F] cursor-pointer"
                  >
                    <option value="none">Unique Stable ID (User + Project + Seq + Frame)</option>
                    <option value="prefix">Add Prefix</option>
                    <option value="suffix">Add Suffix</option>
                    <option value="full">Full Rename (Sequential)</option>
                  </select>
                  {renameMode !== 'none' && (
                    <input
                      type="text"
                      placeholder={
                        renameMode === 'prefix'
                          ? 'e.g. cam1_'
                          : renameMode === 'suffix'
                          ? 'e.g. _v1'
                          : 'e.g. corridor'
                      }
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      className="w-44 bg-white border border-[#C4CCC7] px-2 py-1 font-mono-label text-[#13241F]"
                    />
                  )}
                </div>
                <span className="font-mono-label text-[11px] text-[#76817B] truncate max-w-full">
                  Example: <strong className="text-[#13241F]">{namingPreview}</strong>
                </span>
              </div>
              <p className="text-[11px] text-[#76817B]">
                Applies to all <strong>Live</strong> &amp; <strong>Saved Version</strong> exports — same frame keeps the same name across re-exports for safe merging.
              </p>
            </div>

            <form onSubmit={handleCreateVersion} className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="text"
                placeholder="Version (auto: v1, v2...)"
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                className="w-48 bg-white border border-[#C4CCC7] px-3 py-1.5 text-[#13241F] font-mono-label"
              />
              <input
                type="text"
                placeholder="Notes (optional)"
                value={versionDesc}
                onChange={(e) => setVersionDesc(e.target.value)}
                className="flex-1 min-w-[180px] bg-white border border-[#C4CCC7] px-3 py-1.5 text-[#13241F]"
              />
              <button
                type="submit"
                disabled={creatingVersion}
                className="bg-[#0B7A6F] hover:bg-[#13241F] disabled:opacity-50 text-white font-mono-label px-4 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                {creatingVersion ? 'Saving...' : 'Save Snapshot'}
              </button>
            </form>

            {versionMsg && (
              <p
                className={`font-mono-label text-xs ${
                  versionMsg.startsWith('Error') ? 'text-[#E8553D]' : 'text-[#0B7A6F]'
                }`}
              >
                {versionMsg}
              </p>
            )}

            {versionsData &&
              (versionsData.workspace_diff.added_frames > 0 ||
                versionsData.workspace_diff.modified_frames > 0) && (
                <div className="bg-[#E8553D]/5 border border-[#E8553D]/40 rounded-lg p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-label text-xs font-bold px-2 py-0.5 bg-[#E8553D] text-white">
                          UNSAVED
                        </span>
                        <span className="font-mono-label text-xs text-[#13241F] tabular-nums">
                          +{versionsData.workspace_diff.added_frames} new
                          {versionsData.workspace_diff.modified_frames > 0
                            ? ` / ~${versionsData.workspace_diff.modified_frames} modified`
                            : ''}{' '}
                          frames &bull; +{versionsData.workspace_diff.added_boxes} boxes
                        </span>
                        {versionsData.unsaved_split_counts && (
                          <span className="font-mono-label text-[11px] text-[#76817B] tabular-nums">
                            (T:{versionsData.unsaved_split_counts.train || 0} / V:
                            {versionsData.unsaved_split_counts.val || 0} / Te:
                            {versionsData.unsaved_split_counts.test || 0}
                            {(versionsData.unsaved_split_counts.unassigned || 0) > 0
                              ? ` / U:${versionsData.unsaved_split_counts.unassigned}`
                              : ''}
                            )
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#76817B]">
                        Not saved in a snapshot yet — click Save Snapshot above to freeze as a version.
                      </p>
                      <p className="font-mono-label text-[11px] text-[#76817B]">
                        Assigned naming:{' '}
                        <span className="text-[#13241F] font-semibold">
                          {formatExportFilename(versionsData.unsaved_sample_frame)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowUnsavedClasses((v) => !v)}
                      className="border border-[#E8553D]/40 bg-white hover:bg-[#EEF2EF] text-[#13241F] font-mono-label px-2.5 py-1.5 text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      Classes (
                      {(versionsData.unsaved_class_split_distribution || []).filter((c) => c.total > 0).length}
                      )
                      {showUnsavedClasses ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                  {showUnsavedClasses && (
                    <div className="border-t border-[#E8553D]/20 pt-2.5">
                      <ClassSplitGraph
                        items={(versionsData.unsaved_class_split_distribution || []).filter(
                          (c) => c.total > 0
                        )}
                      />
                    </div>
                  )}
                </div>
              )}

            {versionsData && versionsData.versions.length > 0 && (
              <div className="space-y-2">
                {versionsData.versions.map((v, idx) => {
                  const diff = v.diff_vs_prev;
                  const isInitialVersion = idx === versionsData.versions.length - 1;
                  const deltaCount = diff ? diff.added_frames + diff.modified_frames : v.frame_count;
                  const isExpanded = !!expandedVersions[v.id];
                  const classDist = (v.class_split_distribution || []).filter((c) => c.total > 0);
                  const fullKey = `v-${v.id}-full`;
                  const deltaKey = `v-${v.id}-delta`;
                  return (
                    <div
                      key={v.id}
                      className="bg-white border border-[#C4CCC7] rounded-lg p-3 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-label text-xs font-bold px-2 py-0.5 bg-[#13241F] text-white">
                              {v.version_name}
                            </span>
                            <span className="font-mono-label text-xs text-[#13241F] tabular-nums">
                              {v.frame_count} frames &bull; {v.box_count} boxes
                            </span>
                            <span className="font-mono-label text-[11px] text-[#76817B] tabular-nums">
                              (T:{v.split_counts.train || 0} / V:{v.split_counts.val || 0} / Te:{v.split_counts.test || 0})
                            </span>
                            {!isInitialVersion && diff && (
                              <span className="font-mono-label text-[11px] text-[#0B7A6F] bg-[#0B7A6F]/10 px-1.5 py-0.5">
                                +{diff.added_frames} new / ~{diff.modified_frames} mod
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#76817B]">
                            <span>{v.created_at}</span>
                            {v.created_by && (
                              <span className="font-mono-label text-[#13241F] bg-[#EEF2EF] px-1.5 py-0.5 border border-[#C4CCC7]">
                                by {v.created_by}
                              </span>
                            )}
                            {v.description && <span>&bull; {v.description}</span>}
                          </div>
                          <p className="font-mono-label text-[11px] text-[#76817B]">
                            Assigned naming:{' '}
                            <span className="text-[#13241F] font-semibold">
                              {formatExportFilename(v.sample_frame)}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedVersions((prev) => ({ ...prev, [v.id]: !prev[v.id] }))
                            }
                            className="border border-[#C4CCC7] bg-[#EEF2EF] hover:bg-[#D8DFDB] text-[#13241F] font-mono-label px-2.5 py-1.5 text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                            title="Show class distribution across Train / Val / Test"
                          >
                            Classes ({classDist.length})
                            {isExpanded ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={downloadingKey !== null}
                            onClick={() => {
                              const unassigned = v.split_counts.unassigned || 0;
                              if (unassigned > 0) {
                                setSplitAlertMsg(
                                  `Cannot export ${v.version_name}: ${unassigned} frame(s) do not have a Train / Test / Val split. Please apply Dataset Split and save a new snapshot.`
                                );
                                return;
                              }
                              handleDownloadZip(
                                fullKey,
                                api.exportVersionYoloUrl(projectId, v.id, false, renameMode, renameValue, username),
                                `${projectName}_${v.version_name}_yolo.zip`
                              );
                            }}
                            className="bg-[#13241F] hover:bg-[#0B7A6F] disabled:opacity-60 text-white font-mono-label px-3 py-1.5 text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer"
                            title={`Download all ${v.frame_count} frames saved in ${v.version_name}`}
                          >
                            {downloadingKey === fullKey ? (
                              <>
                                <Loader2 className="w-3 h-3 animate-spin" />
                                Preparing...
                              </>
                            ) : (
                              <>
                                <Download className="w-3 h-3" />
                                {isInitialVersion ? `Download (${v.frame_count}f)` : `All (${v.frame_count}f)`}
                              </>
                            )}
                          </button>
                          {!isInitialVersion && (
                            <button
                              type="button"
                              disabled={deltaCount === 0 || downloadingKey !== null}
                              onClick={() =>
                                handleDownloadZip(
                                  deltaKey,
                                  api.exportVersionYoloUrl(projectId, v.id, true, renameMode, renameValue, username),
                                  `${projectName}_${v.version_name}_delta_yolo.zip`
                                )
                              }
                              className={`font-mono-label px-3 py-1.5 text-[11px] flex items-center gap-1.5 transition-colors border ${
                                deltaCount > 0
                                  ? 'bg-[#E8553D] hover:bg-[#d1432c] text-white border-[#E8553D] cursor-pointer disabled:opacity-60'
                                  : 'bg-[#EEF2EF] text-[#76817B] border-[#C4CCC7] cursor-not-allowed opacity-60'
                              }`}
                              title="Download only the new or modified frames added since the previous version"
                            >
                              {downloadingKey === deltaKey ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  Preparing...
                                </>
                              ) : (
                                <>
                                  <Download className="w-3 h-3" />
                                  New Only (+{deltaCount}f)
                                </>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(v)}
                            className="p-1.5 text-[#76817B] hover:text-[#E8553D] border border-[#C4CCC7] bg-white cursor-pointer"
                            title={`Delete ${v.version_name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-[#E2E7E4] pt-2.5">
                          <ClassSplitGraph items={classDist} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ANALYTICS */}
      {subTab === 'analytics' && analytics && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Class Distribution Graph */}
          <div className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-[#13241F] flex items-center gap-2 text-sm">
                <PieChart className="w-4 h-4 text-[#E8553D]" />
                Class Distribution Graph
              </h3>
              <div className="flex items-center gap-3">
                {hoveredClass && (
                  <span className="font-mono-label text-[11px] bg-[#13241F] text-white px-2 py-0.5">
                    {hoveredClass.name}: {hoveredClass.count}
                  </span>
                )}
                <label className="flex items-center gap-1.5 font-mono-label text-[11px] text-[#76817B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hideEmptyClasses}
                    onChange={(e) => setHideEmptyClasses(e.target.checked)}
                    className="accent-[#0B7A6F]"
                  />
                  Hide 0-count
                </label>
              </div>
            </div>

            {analytics.class_distribution.length === 0 ? (
              <p className="text-xs text-[#76817B]">No classes defined yet.</p>
            ) : (
              (() => {
                const items = hideEmptyClasses
                  ? analytics.class_distribution.filter((c) => c.count > 0)
                  : analytics.class_distribution;
                const chartItems = items.length > 0 ? items : analytics.class_distribution;
                const chartW = Math.max(480, chartItems.length * 48);
                const chartH = 260;
                const padL = 44;
                const padR = 20;
                const padT = 24;
                const padB = 92;
                const plotW = chartW - padL - padR;
                const plotH = chartH - padT - padB;
                const barSlot = plotW / Math.max(1, chartItems.length);
                const barW = Math.min(30, Math.max(16, barSlot * 0.58));
                const ticks = [0, 0.25, 0.5, 0.75, 1];

                return (
                  <div className="bg-white border border-[#C4CCC7] p-2 overflow-x-auto">
                    <svg
                      width={chartW}
                      height={chartH}
                      viewBox={`0 0 ${chartW} ${chartH}`}
                      className="block"
                    >
                      {ticks.map((t) => {
                        const y = padT + plotH * (1 - t);
                        const val = Math.round(maxClassCount * t);
                        return (
                          <g key={t}>
                            <line
                              x1={padL}
                              y1={y}
                              x2={chartW - padR}
                              y2={y}
                              stroke="#E2E7E4"
                              strokeWidth={1}
                            />
                            <text
                              x={padL - 8}
                              y={y + 4}
                              textAnchor="end"
                              fill="#76817B"
                              fontSize={11}
                              fontFamily="Space Mono, monospace"
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}

                      {chartItems.map((c, idx) => {
                        const h = maxClassCount > 0 ? (c.count / maxClassCount) * plotH : 0;
                        const x = padL + idx * barSlot + (barSlot - barW) / 2;
                        const y = padT + plotH - h;
                        const labelX = x + barW / 2;
                        const labelY = padT + plotH + 14;
                        return (
                          <g
                            key={c.class_id}
                            onMouseEnter={() =>
                              setHoveredClass({ name: c.name, count: c.count, color: c.color })
                            }
                            onMouseLeave={() => setHoveredClass(null)}
                            className="cursor-pointer"
                          >
                            <rect
                              x={x}
                              y={Math.min(y, padT + plotH - 2)}
                              width={barW}
                              height={Math.max(2, h)}
                              fill={c.color}
                              opacity={c.count === 0 ? 0.25 : 0.92}
                            />
                            {c.count > 0 && (
                              <text
                                x={labelX}
                                y={y - 6}
                                textAnchor="middle"
                                fill="#13241F"
                                fontSize={11}
                                fontWeight="bold"
                                fontFamily="Space Mono, monospace"
                              >
                                {c.count}
                              </text>
                            )}
                            <text
                              x={labelX}
                              y={labelY}
                              textAnchor="end"
                              transform={`rotate(-40 ${labelX} ${labelY})`}
                              fill="#13241F"
                              fontSize={11}
                              fontFamily="Space Mono, monospace"
                            >
                              {c.name.length > 16 ? `${c.name.slice(0, 15)}…` : c.name}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                );
              })()
            )}

            <div className="pt-2 border-t border-[#C4CCC7] grid grid-cols-3 gap-2 font-mono-label text-xs text-[#76817B]">
              <div>SMALL: <strong className="text-[#13241F]">{analytics.size_buckets.small}</strong></div>
              <div>MEDIUM: <strong className="text-[#13241F]">{analytics.size_buckets.medium}</strong></div>
              <div>LARGE: <strong className="text-[#13241F]">{analytics.size_buckets.large}</strong></div>
            </div>
          </div>

          {/* 10x10 Spatial Heatmap */}
          <div className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#13241F] text-sm">Spatial Heatmap</h3>
              <span className="font-mono-label text-[11px] text-[#76817B]">
                AR {analytics.avg_aspect_ratio} · AREA {(analytics.avg_box_area * 100).toFixed(2)}%
              </span>
            </div>
            <div className="grid grid-cols-10 gap-1 aspect-video max-h-56 bg-white p-2 border border-[#C4CCC7]">
              {analytics.heatmap.flatMap((row, r) =>
                row.map((val, c) => {
                  const alpha = val === 0 ? 0.06 : 0.2 + (val / maxHeat) * 0.8;
                  return (
                    <div
                      key={`${r}-${c}`}
                      title={`Cell (${c},${r}): ${val} boxes`}
                      style={{ backgroundColor: `rgba(232, 85, 61, ${alpha})` }}
                      className="flex items-center justify-center font-mono-label text-[10px] text-[#13241F]"
                    >
                      {val > 0 ? val : ''}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: IMPORT YOLO */}
      {subTab === 'import' && (
        <div className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-5 space-y-3 max-w-xl">
          <h3 className="font-bold text-sm text-[#13241F] flex items-center gap-2">
            <FolderInput className="w-4 h-4 text-[#E8553D]" />
            Import Existing YOLO Dataset
          </h3>
          <form onSubmit={handleYoloImport} className="space-y-2.5 text-xs">
            <input
              type="text"
              placeholder="Images directory path (e.g., /data/images/train)"
              value={imagesDir}
              onChange={(e) => setImagesDir(e.target.value)}
              required
              className="w-full bg-white border border-[#C4CCC7] px-3 py-2 text-[#13241F]"
            />
            <input
              type="text"
              placeholder="Labels directory path (e.g., /data/labels/train)"
              value={labelsDir}
              onChange={(e) => setLabelsDir(e.target.value)}
              required
              className="w-full bg-white border border-[#C4CCC7] px-3 py-2 text-[#13241F]"
            />
            <input
              type="text"
              placeholder="classes.txt or data.yaml path (optional)"
              value={classesFile}
              onChange={(e) => setClassesFile(e.target.value)}
              className="w-full bg-white border border-[#C4CCC7] px-3 py-2 text-[#13241F]"
            />
            <button
              type="submit"
              disabled={importingYolo}
              className="bg-[#0B7A6F] hover:bg-[#096158] disabled:opacity-50 text-white font-mono-label px-4 py-2 text-xs cursor-pointer transition-colors"
            >
              {importingYolo ? 'Importing...' : 'Import YOLO Folder'}
            </button>
          </form>
          {importMsg && <p className="font-mono-label text-xs text-[#0B7A6F]">{importMsg}</p>}
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete Dataset Version"
        message={`Delete snapshot "${deleteTarget?.version_name}"? Your project frames and annotations will NOT be deleted—only this saved version snapshot.`}
        confirmLabel="Delete Version"
        onConfirm={handleConfirmDeleteVersion}
        onCancel={() => setDeleteTarget(null)}
      />

      {splitAlertMsg && (
        <div
          onClick={() => setSplitAlertMsg(null)}
          className="fixed inset-0 z-50 bg-[#13241F]/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#EEF2EF] border border-[#13241F] rounded-xl overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3.5 border-b border-[#C4CCC7] bg-[#E2E7E4] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#E8553D]" />
              <h3 className="text-sm font-bold text-[#13241F]">Dataset Split Required</h3>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-[#13241F] leading-relaxed">{splitAlertMsg}</p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSplitAlertMsg(null);
                    setSubTab('versions');
                  }}
                  className="px-4 py-1.5 bg-[#E8553D] hover:bg-[#C83E28] text-white font-mono-label text-xs cursor-pointer"
                >
                  Go to Step 1: Split
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
