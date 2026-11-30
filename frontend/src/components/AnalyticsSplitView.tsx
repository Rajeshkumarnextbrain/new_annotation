import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Download,
  FolderInput,
  History,
  PieChart,
  Plus,
  RefreshCw,
  Split,
  Trash2,
} from 'lucide-react';
import type { AnalyticsData, DatasetVersion, VersionsListResponse } from '../types';
import { api } from '../api/client';
import { ConfirmModal } from './ConfirmModal';

interface Props {
  projectId: number;
  projectName?: string;
  username?: string;
  onRefreshProject: () => void;
}

export const AnalyticsSplitView: React.FC<Props> = ({
  projectId,
  projectName = 'project',
  username = '',
  onRefreshProject,
}) => {
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [importingYolo, setImportingYolo] = useState(false);

  const [trainRatio, setTrainRatio] = useState(70);
  const [valRatio, setValRatio] = useState(20);
  const [testRatio, setTestRatio] = useState(10);
  const [stratified, setStratified] = useState(true);
  const [videoAware, setVideoAware] = useState(true);
  const [perVideoSequential, setPerVideoSequential] = useState(true);
  const [includeUnannotated, setIncludeUnannotated] = useState(false);
  const [preserveSplits, setPreserveSplits] = useState(false);
  const [preserveVersionId, setPreserveVersionId] = useState<number | ''>('');
  const [splitMsg, setSplitMsg] = useState('');

  const [versionsData, setVersionsData] = useState<VersionsListResponse | null>(null);
  const [versionName, setVersionName] = useState('');
  const [versionDesc, setVersionDesc] = useState('');
  const [creatingVersion, setCreatingVersion] = useState(false);
  const [versionMsg, setVersionMsg] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DatasetVersion | null>(null);
  const [expandedVersions, setExpandedVersions] = useState<Record<number, boolean>>({});

  const [renameMode, setRenameMode] = useState<'none' | 'prefix' | 'suffix' | 'full'>('none');
  const [renameValue, setRenameValue] = useState('');
  const [hideEmptyClasses, setHideEmptyClasses] = useState(false);
  const [hoveredClass, setHoveredClass] = useState<{
    name: string;
    count: number;
    color: string;
  } | null>(null);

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
    try {
      const res = await api.splitDataset(projectId, {
        train_ratio: trainRatio / 100,
        val_ratio: valRatio / 100,
        test_ratio: testRatio / 100,
        stratified,
        video_aware: videoAware,
        per_video_sequential: perVideoSequential,
        include_unannotated: includeUnannotated,
        preserve_existing_splits: preserveSplits,
        preserve_version_id: preserveSplits && preserveVersionId !== '' ? Number(preserveVersionId) : null,
      });
      const preservedNote =
        preserveSplits && res.preserved_frames !== undefined
          ? ` (${res.preserved_frames} preserved, ${res.newly_split_frames ?? 0} newly split)`
          : '';
      setSplitMsg(
        `Split ${res.total_frames} frames${preservedNote} → Train: ${res.splits.train || 0}, Val: ${
          res.splits.val || 0
        }, Test: ${res.splits.test || 0}`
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
      setVersionMsg(`Saved snapshot ${created.version_name} (${created.frame_count} frames, ${created.box_count} boxes)`);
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
        `Imported ${res.imported_frames} frames and ${res.imported_annotations} YOLO annotations.`
      );
      setImagesDir('');
      setLabelsDir('');
      setClassesFile('');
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

  return (
    <div className="max-w-6xl w-full mx-auto p-6 space-y-5">
      <div className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-[#13241F] flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#E8553D]" />
          Dataset Splitting, Analytics & YOLO Export
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={loadAnalytics}
            className="border border-[#76817B] text-[#13241F] hover:bg-[#13241F] hover:text-white px-3 py-1.5 font-mono-label text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <a
            href={api.exportYoloUrl(projectId, renameMode, renameValue, includeUnannotated, username)}
            className="bg-[#E8553D] hover:bg-[#C83E28] text-white font-mono-label px-4 py-1.5 text-xs flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export YOLO (.zip)
          </a>
        </div>
      </div>

      {/* Export File Rename Options */}
      <div className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono-label font-bold text-[#13241F] uppercase">
            Export File Naming:
          </span>
          <select
            value={renameMode}
            onChange={(e) => setRenameMode(e.target.value as 'none' | 'prefix' | 'suffix' | 'full')}
            className="bg-white border border-[#C4CCC7] px-2.5 py-1.5 font-mono-label text-[#13241F]"
          >
            <option value="none">Keep Original Names</option>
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
              className="w-48 bg-white border border-[#C4CCC7] px-2.5 py-1.5 font-mono-label text-[#13241F]"
            />
          )}
        </div>
        <span className="font-mono-label text-[11px] text-[#76817B]">
          Preview:{' '}
          <strong className="text-[#13241F]">
            {renameMode === 'prefix'
              ? `${renameValue || 'prefix_'}s1_frame_000000.jpg`
              : renameMode === 'suffix'
              ? `s1_frame_000000${renameValue || '_suffix'}.jpg`
              : renameMode === 'full'
              ? `${renameValue || 'frame'}_000001.jpg`
              : `${
                  username.trim()
                    ? `${username.trim().replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^_+|_+$/g, '')}_`
                    : ''
                }${projectName.replace(/[^a-zA-Z0-9_-]/g, '_')}_YYYYMMDD_HHMMSS_s1_f1_frame_000000.jpg`}
          </strong>
        </span>
      </div>

      {/* Dataset Versions & Incremental Export */}
      <div className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#0B7A6F]" />
            <h3 className="font-bold text-sm text-[#13241F]">
              Dataset Versions &amp; Incremental Export
            </h3>
          </div>
          {versionsData && (
            <div className="font-mono-label text-[11px] flex flex-wrap items-center gap-2">
              {versionsData.versions.length === 0 ? (
                <span className="text-[#76817B]">
                  No snapshots saved yet ({versionsData.workspace_frames} annotated frames ready)
                </span>
              ) : versionsData.workspace_diff.added_frames === 0 &&
                versionsData.workspace_diff.modified_frames === 0 &&
                versionsData.workspace_diff.removed_frames === 0 ? (
                <span className="px-2 py-0.5 bg-[#0B7A6F]/15 text-[#0B7A6F] border border-[#0B7A6F]/30">
                  Workspace matches {versionsData.versions[0].version_name}
                </span>
              ) : (
                <span className="px-2 py-0.5 bg-[#E8553D]/15 text-[#E8553D] border border-[#E8553D]/30">
                  Unsaved vs {versionsData.versions[0].version_name}: +{versionsData.workspace_diff.added_frames}f, ~{versionsData.workspace_diff.modified_frames}mod, +{versionsData.workspace_diff.added_boxes}b
                </span>
              )}
            </div>
          )}
        </div>

        <form onSubmit={handleCreateVersion} className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="text"
            placeholder="Version (auto: v1, v2...)"
            value={versionName}
            onChange={(e) => setVersionName(e.target.value)}
            className="w-52 bg-white border border-[#C4CCC7] px-3 py-1.5 text-[#13241F] font-mono-label"
          />
          <input
            type="text"
            placeholder="Notes (e.g., Added night camera clips)"
            value={versionDesc}
            onChange={(e) => setVersionDesc(e.target.value)}
            className="flex-1 min-w-[200px] bg-white border border-[#C4CCC7] px-3 py-1.5 text-[#13241F]"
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
          <p className={`font-mono-label text-xs ${versionMsg.startsWith('Error') ? 'text-[#E8553D]' : 'text-[#0B7A6F]'}`}>
            {versionMsg}
          </p>
        )}

        {versionsData && versionsData.versions.length > 0 && (
          <div className="space-y-2">
            {versionsData.versions.map((v) => {
              const diff = v.diff_vs_prev;
              const deltaCount = diff ? diff.added_frames + diff.modified_frames : v.frame_count;
              const isExpanded = !!expandedVersions[v.id];
              const classDist = (v.class_split_distribution || []).filter((c) => c.total > 0);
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
                        {diff && (
                          <span className="font-mono-label text-[11px] text-[#0B7A6F] bg-[#0B7A6F]/10 px-1.5 py-0.5">
                            +{diff.added_frames}f / ~{diff.modified_frames}m / +{diff.added_boxes}b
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
                      <a
                        href={api.exportVersionYoloUrl(projectId, v.id, false, renameMode, renameValue, username)}
                        download
                        className="bg-[#13241F] hover:bg-[#0B7A6F] text-white font-mono-label px-3 py-1.5 text-[11px] flex items-center gap-1.5 transition-colors"
                        title="Export all frames & labels in this version"
                      >
                        <Download className="w-3 h-3" />
                        Full (.zip)
                      </a>
                      <a
                        href={
                          deltaCount > 0
                            ? api.exportVersionYoloUrl(projectId, v.id, true, renameMode, renameValue, username)
                            : undefined
                        }
                        download
                        aria-disabled={deltaCount === 0}
                        onClick={(e) => {
                          if (deltaCount === 0) e.preventDefault();
                        }}
                        className={`font-mono-label px-3 py-1.5 text-[11px] flex items-center gap-1.5 transition-colors border ${
                          deltaCount > 0
                            ? 'bg-[#E8553D] hover:bg-[#d1432c] text-white border-[#E8553D]'
                            : 'bg-[#EEF2EF] text-[#76817B] border-[#C4CCC7] cursor-not-allowed opacity-60'
                        }`}
                        title="Export only newly added or modified frames since the previous version"
                      >
                        <Download className="w-3 h-3" />
                        Delta Only ({deltaCount}f)
                      </a>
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
                    <div className="border-t border-[#E2E7E4] pt-2.5 overflow-x-auto">
                      {classDist.length === 0 ? (
                        <p className="font-mono-label text-[11px] text-[#76817B]">
                          No bounding boxes in this snapshot.
                        </p>
                      ) : (
                        <table className="w-full text-left font-mono-label text-[11px] border-collapse">
                          <thead>
                            <tr className="text-[#76817B] border-b border-[#E2E7E4]">
                              <th className="py-1 pr-3 font-semibold">CLASS</th>
                              <th className="py-1 px-2 text-right font-semibold">TRAIN</th>
                              <th className="py-1 px-2 text-right font-semibold">VAL</th>
                              <th className="py-1 px-2 text-right font-semibold">TEST</th>
                              <th className="py-1 pl-2 text-right font-semibold">TOTAL</th>
                              <th className="py-1 pl-4 w-36 font-semibold">SPLIT RATIO</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EEF2EF]">
                            {classDist.map((c) => {
                              const trPct = c.total ? (c.train / c.total) * 100 : 0;
                              const vaPct = c.total ? (c.val / c.total) * 100 : 0;
                              const tePct = c.total ? (c.test / c.total) * 100 : 0;
                              return (
                                <tr key={c.class_id} className="text-[#13241F]">
                                  <td className="py-1.5 pr-3 flex items-center gap-2">
                                    <span
                                      className="w-2.5 h-2.5 inline-block shrink-0"
                                      style={{ backgroundColor: c.color }}
                                    />
                                    <span className="font-sans font-medium">{c.name}</span>
                                  </td>
                                  <td className="py-1.5 px-2 text-right tabular-nums text-[#0B7A6F]">
                                    {c.train}
                                  </td>
                                  <td className="py-1.5 px-2 text-right tabular-nums text-amber-700">
                                    {c.val}
                                  </td>
                                  <td className="py-1.5 px-2 text-right tabular-nums text-[#E8553D]">
                                    {c.test}
                                  </td>
                                  <td className="py-1.5 pl-2 text-right tabular-nums font-bold">
                                    {c.total}
                                  </td>
                                  <td className="py-1.5 pl-4">
                                    <div className="h-2 w-full bg-[#EEF2EF] flex overflow-hidden">
                                      {trPct > 0 && (
                                        <div
                                          style={{ width: `${trPct}%` }}
                                          className="bg-[#0B7A6F]"
                                          title={`Train: ${trPct.toFixed(1)}%`}
                                        />
                                      )}
                                      {vaPct > 0 && (
                                        <div
                                          style={{ width: `${vaPct}%` }}
                                          className="bg-amber-500"
                                          title={`Val: ${vaPct.toFixed(1)}%`}
                                        />
                                      )}
                                      {tePct > 0 && (
                                        <div
                                          style={{ width: `${tePct}%` }}
                                          className="bg-[#E8553D]"
                                          title={`Test: ${tePct.toFixed(1)}%`}
                                        />
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Summary Cards */}
      {analytics && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'TOTAL FRAMES', val: analytics.total_frames, color: 'text-[#13241F]' },
            { label: 'ANNOTATED', val: analytics.annotated_frames, color: 'text-[#0B7A6F]' },
            { label: 'UNANNOTATED', val: analytics.unannotated_frames, color: 'text-[#E8553D]' },
            { label: 'TOTAL BOXES', val: analytics.total_annotations, color: 'text-[#13241F]' },
          ].map((card) => (
            <div key={card.label} className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-4">
              <p className="font-mono-label text-[11px] text-[#76817B]">{card.label}</p>
              <p className={`text-2xl font-bold mt-1 tabular-nums ${card.color}`}>{card.val}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Train / Val / Test Splitter */}
        <div className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-5 space-y-4">
          <h3 className="font-bold text-sm text-[#13241F] flex items-center gap-2">
            <Split className="w-4 h-4 text-[#0B7A6F]" />
            Train / Val / Test Splitter
          </h3>
          <div className="grid grid-cols-3 gap-3 font-mono-label text-xs">
            <div>
              <label className="text-[#76817B] block mb-1">TRAIN (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={trainRatio}
                onChange={(e) => setTrainRatio(Number(e.target.value))}
                className="w-full bg-white border border-[#C4CCC7] px-2.5 py-1.5 text-[#13241F] tabular-nums"
              />
            </div>
            <div>
              <label className="text-[#76817B] block mb-1">VAL (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={valRatio}
                onChange={(e) => setValRatio(Number(e.target.value))}
                className="w-full bg-white border border-[#C4CCC7] px-2.5 py-1.5 text-[#13241F] tabular-nums"
              />
            </div>
            <div>
              <label className="text-[#76817B] block mb-1">TEST (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={testRatio}
                onChange={(e) => setTestRatio(Number(e.target.value))}
                className="w-full bg-white border border-[#C4CCC7] px-2.5 py-1.5 text-[#13241F] tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-[#13241F]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={perVideoSequential}
                onChange={(e) => setPerVideoSequential(e.target.checked)}
                className="accent-[#0B7A6F]"
              />
              Per-Video Sequential (Train → Val → Test, non-random)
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
            <div className="flex flex-wrap items-center gap-2 w-full">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={preserveSplits}
                  onChange={(e) => setPreserveSplits(e.target.checked)}
                  className="accent-[#0B7A6F]"
                />
                Preserve previous splits (only split new frames)
              </label>
              {preserveSplits && versionsData && versionsData.versions.length > 0 && (
                <select
                  value={preserveVersionId}
                  onChange={(e) => setPreserveVersionId(e.target.value ? Number(e.target.value) : '')}
                  className="bg-white border border-[#C4CCC7] px-2 py-1 text-xs font-mono-label text-[#13241F]"
                >
                  <option value="">Latest ({versionsData.versions[0].version_name})</option>
                  {versionsData.versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.version_name} ({v.frame_count}f)
                    </option>
                  ))}
                </select>
              )}
            </div>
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

          <div className="flex items-center justify-between gap-3">
            <button
              onClick={handleSplit}
              disabled={splitting}
              className="bg-[#13241F] hover:bg-[#0B7A6F] disabled:opacity-50 text-white font-mono-label px-4 py-2 text-xs cursor-pointer transition-colors"
            >
              {splitting ? 'Splitting...' : 'Apply Dataset Split'}
            </button>
            {analytics && (
              <div className="flex gap-3 font-mono-label text-xs text-[#76817B] tabular-nums">
                <span>T: {analytics.split_distribution.train || 0}</span>
                <span>V: {analytics.split_distribution.val || 0}</span>
                <span>Te: {analytics.split_distribution.test || 0}</span>
              </div>
            )}
          </div>
          {splitMsg && <p className="font-mono-label text-xs text-[#0B7A6F]">{splitMsg}</p>}
        </div>

        {/* Import Existing YOLO Folder */}
        <div className="bg-[#EEF2EF] border border-[#C4CCC7] rounded-xl p-5 space-y-3">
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
      </div>

      {/* Analytics Charts */}
      {analytics && (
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
                      {/* Horizontal Gridlines & Y-Axis Ticks */}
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

                      {/* Bars */}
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

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete Dataset Version"
        message={`Delete snapshot "${deleteTarget?.version_name}"? Your project frames and annotations will NOT be deleted—only this saved version snapshot.`}
        confirmLabel="Delete Version"
        onConfirm={handleConfirmDeleteVersion}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
