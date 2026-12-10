import type {
  AnalyticsData,
  AnnotationBox,
  ClassItem,
  DatasetVersion,
  ExtractionJob,
  FrameItem,
  MediaSequence,
  Project,
  RemixBox,
  RemixClassMappingInput,
  RemixSessionDetail,
  RemixSessionSummary,
  TrackSummary,
  UserAccount,
  VersionsListResponse,
  VideoItem,
} from '../types';

const BASE = '/api';

let activeRequests = 0;
const listeners = new Set<(count: number) => void>();

function notify() {
  listeners.forEach((fn) => fn(activeRequests));
}

export function subscribeLoading(fn: (count: number) => void): () => void {
  listeners.add(fn);
  fn(activeRequests);
  return () => listeners.delete(fn);
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  activeRequests += 1;
  notify();
  try {
    const res = await fetch(`${BASE}${url}`, options);
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const data = await res.json();
        msg = data.detail || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return res.json();
  } finally {
    activeRequests = Math.max(0, activeRequests - 1);
    notify();
  }
}

export const api = {
  // Auth / Login
  login: (username: string) =>
    request<UserAccount>('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username }),
    }),
  listUsers: () => request<UserAccount[]>('/auth/users'),

  // Projects
  listProjects: () => request<Project[]>('/projects'),
  createProject: (name: string, description = '') =>
    request<Project>('/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description }),
    }),
  deleteProject: (id: number) =>
    request<{ ok: boolean }>(`/projects/${id}`, { method: 'DELETE' }),

  // Classes
  listClasses: (projectId: number) =>
    request<ClassItem[]>(`/projects/${projectId}/classes`),
  createClass: (projectId: number, name: string, color?: string, hotkey?: string) =>
    request<ClassItem>(`/projects/${projectId}/classes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, color, hotkey }),
    }),
  updateClass: (projectId: number, classId: number, data: Partial<ClassItem>) =>
    request<ClassItem>(`/projects/${projectId}/classes/${classId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),
  deleteClass: (projectId: number, classId: number) =>
    request<{ ok: boolean }>(`/projects/${projectId}/classes/${classId}`, {
      method: 'DELETE',
    }),

  // Sequences & Image Import
  listSequences: (projectId: number) =>
    request<MediaSequence[]>(`/projects/${projectId}/sequences`),
  deleteSequence: (projectId: number, seqId: number) =>
    request<{ ok: boolean }>(`/projects/${projectId}/sequences/${seqId}`, {
      method: 'DELETE',
    }),
  importFolder: (projectId: number, folder_path: string, sequence_name?: string) =>
    request<{ sequence_id: number; imported_count: number }>(
      `/projects/${projectId}/import/folder`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folder_path, sequence_name }),
      }
    ),
  uploadImages: (projectId: number, sequenceName: string, files: File[]) => {
    const fd = new FormData();
    fd.append('sequence_name', sequenceName);
    files.forEach((f) => fd.append('files', f));
    return request<{ sequence_id: number; imported_count: number }>(
      `/projects/${projectId}/import/images-upload`,
      { method: 'POST', body: fd }
    );
  },

  // Videos & Clip Extraction
  listVideos: (projectId: number) =>
    request<VideoItem[]>(`/projects/${projectId}/videos`),
  uploadVideos: (projectId: number, files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    return request<VideoItem[]>(`/projects/${projectId}/videos/upload`, {
      method: 'POST',
      body: fd,
    });
  },
  linkVideo: (projectId: number, file_path: string, name?: string) =>
    request<VideoItem>(`/projects/${projectId}/videos/link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file_path, name }),
    }),
  deleteVideo: (projectId: number, videoId: number) =>
    request<{ ok: boolean }>(`/projects/${projectId}/videos/${videoId}`, {
      method: 'DELETE',
    }),
  extractClips: (
    projectId: number,
    payload: {
      video_id: number;
      clips: { start: number; end: number; label?: string }[];
      mode: 'all' | 'fps' | 'every_n';
      value: number;
      skip_duplicates: boolean;
      dup_threshold?: number;
      merge_clips: boolean;
      sequence_name?: string;
    }
  ) =>
    request<{ job_id: string; status: string }>(
      `/projects/${projectId}/videos/extract-clips`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),
  getJob: (projectId: number, jobId: string) =>
    request<ExtractionJob>(`/projects/${projectId}/jobs/${jobId}`),

  // Frames & Annotations
  listFrames: (sequenceId: number) =>
    request<FrameItem[]>(`/sequences/${sequenceId}/frames`),
  listTracks: (sequenceId: number) =>
    request<TrackSummary[]>(`/sequences/${sequenceId}/tracks`),
  getFrameAnnotations: (frameId: number) =>
    request<AnnotationBox[]>(`/frames/${frameId}/annotations`),
  saveFrameAnnotations: (frameId: number, annotations: AnnotationBox[]) =>
    request<AnnotationBox[]>(`/frames/${frameId}/annotations`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        annotations: annotations.map((a) => ({
          class_id: a.class_id,
          x: a.x,
          y: a.y,
          w: a.w,
          h: a.h,
          track_id: a.track_id,
          is_keyframe: a.is_keyframe,
          interpolated: a.interpolated,
        })),
      }),
    }),
  copyFromFrame: (frameId: number, sourceFrameId: number) =>
    request<AnnotationBox[]>(`/frames/${frameId}/copy-from/${sourceFrameId}`, {
      method: 'POST',
    }),
  interpolateTrack: (sequence_id: number, track_id: number) =>
    request<{ interpolated_count: number }>('/tracking/interpolate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sequence_id, track_id }),
    }),
  opencvTrackForward: (
    sequence_id: number,
    source_frame_id: number,
    annotation_id: number | null = null,
    num_frames = 10
  ) =>
    request<{ tracked_objects: number; tracked_frames: number }>('/tracking/opencv-forward', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sequence_id, source_frame_id, annotation_id, num_frames }),
    }),

  // Splitting, Analytics, YOLO Import/Export
  splitDataset: (
    projectId: number,
    payload: {
      train_ratio: number;
      val_ratio: number;
      test_ratio: number;
      stratified: boolean;
      video_aware: boolean;
      per_video_sequential: boolean;
      include_unannotated?: boolean;
      preserve_existing_splits?: boolean;
      preserve_version_id?: number | null;
      seed?: number;
    }
  ) =>
    request<{
      splits: Record<string, number>;
      total_frames: number;
      preserved_frames?: number;
      newly_split_frames?: number;
    }>(
      `/projects/${projectId}/split`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),
  listVersions: (projectId: number) =>
    request<VersionsListResponse>(`/projects/${projectId}/versions`),
  createVersion: (
    projectId: number,
    payload: { version_name?: string; description?: string; created_by?: string; include_unannotated?: boolean }
  ) =>
    request<DatasetVersion>(`/projects/${projectId}/versions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteVersion: (projectId: number, versionId: number) =>
    request<{ deleted: boolean; id: number }>(`/projects/${projectId}/versions/${versionId}`, {
      method: 'DELETE',
    }),
  exportVersionYoloUrl: (
    projectId: number,
    versionId: number,
    deltaOnly = false,
    renameMode = 'none',
    renameValue = '',
    username = ''
  ) => {
    const params = new URLSearchParams({
      delta_only: String(deltaOnly),
      rename_mode: renameMode,
      rename_value: renameValue,
      username,
    });
    return `${BASE}/projects/${projectId}/versions/${versionId}/export/yolo?${params.toString()}`;
  },
  getAnalytics: (projectId: number) =>
    request<AnalyticsData>(`/projects/${projectId}/analytics`),
  importYoloFolder: (
    projectId: number,
    payload: {
      images_dir: string;
      labels_dir: string;
      classes_file?: string;
      sequence_name?: string;
    }
  ) =>
    request<{ sequence_id: number; imported_frames: number; imported_annotations: number }>(
      `/projects/${projectId}/import/yolo-folder`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),
  exportYoloUrl: (
    projectId: number,
    renameMode = 'none',
    renameValue = '',
    includeUnannotated = false,
    username = ''
  ) => {
    const params = new URLSearchParams({
      rename_mode: renameMode,
      rename_value: renameValue,
      include_unannotated: String(includeUnannotated),
      username,
    });
    return `${BASE}/projects/${projectId}/export/yolo?${params.toString()}`;
  },
  frameImageUrl: (frameId: number) => `${BASE}/media/frame/${frameId}`,
  videoStreamUrl: (videoId: number) => `${BASE}/media/video/${videoId}`,
  getVideoStatus: (videoId: number) =>
    request<{ status: 'ready' | 'transcoding' | 'error'; error?: string }>(
      `/media/video/${videoId}/status`
    ),

  // Standalone Dataset Remixer
  browseRemixFolders: (path?: string) => {
    const q = path ? `?path=${encodeURIComponent(path)}` : '';
    return request<{
      current_path: string;
      parent_path: string | null;
      is_yolo_dataset: boolean;
      folders: { name: string; path: string; is_yolo_dataset: boolean }[];
    }>(`/remix/browse${q}`);
  },
  createRemixFolder: (parent_path: string, folder_name: string) =>
    request<{ ok: boolean; path: string; name: string }>('/remix/mkdir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parent_path, folder_name }),
    }),
  listRemixSessions: () => request<RemixSessionSummary[]>('/remix/sessions'),
  getRemixSession: (sessionId: string) =>
    request<RemixSessionDetail>(`/remix/${sessionId}`),
  deleteRemixSession: (sessionId: string) =>
    request<{ ok: boolean }>(`/remix/sessions/${sessionId}`, { method: 'DELETE' }),
  loadRemixFolder: (folder_path: string, name?: string) =>
    request<RemixSessionDetail>('/remix/load-folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folder_path, name }),
    }),
  loadRemixZip: (file: File, name?: string) => {
    const fd = new FormData();
    fd.append('file', file);
    if (name) fd.append('name', name);
    return request<RemixSessionDetail>('/remix/load-zip', {
      method: 'POST',
      body: fd,
    });
  },
  loadRemixFiles: (files: FileList | File[], name?: string) => {
    const fd = new FormData();
    const arr = Array.from(files);
    for (const f of arr) {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      fd.append('files', f);
      fd.append('relative_paths', rel);
    }
    if (name) fd.append('name', name);
    return request<RemixSessionDetail>('/remix/load-files', {
      method: 'POST',
      body: fd,
    });
  },
  remixImageUrl: (sessionId: string, imageId: string) =>
    `${BASE}/remix/${sessionId}/image/${imageId}`,
  addRemixClass: (sessionId: string, payload: { name: string; id?: number; color?: string }) =>
    request<{ class: { id: number; name: string; color: string }; detail: RemixSessionDetail }>(
      `/remix/${sessionId}/classes/add`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),
  transformRemixClasses: (
    sessionId: string,
    payload: {
      mappings: RemixClassMappingInput[];
      new_classes?: { id?: number; name: string; color?: string }[];
      compact_ids?: boolean;
      prune_empty_images?: boolean;
    }
  ) =>
    request<{ ok: boolean; deleted_images: number; detail: RemixSessionDetail }>(
      `/remix/${sessionId}/classes/transform`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),
  deleteRemixImages: (
    sessionId: string,
    payload: { image_ids?: string[]; delete_empty?: boolean }
  ) =>
    request<{ ok: boolean; removed_count: number; detail: RemixSessionDetail }>(
      `/remix/${sessionId}/images/delete`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),
  updateRemixImageBoxes: (sessionId: string, imageId: string, boxes: RemixBox[]) =>
    request<{ ok: boolean; detail: RemixSessionDetail }>(
      `/remix/${sessionId}/images/${imageId}/boxes`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ boxes }),
      }
    ),
  exportRemixZipUrl: (
    sessionId: string,
    renameMode = 'none',
    renameValue = '',
    addDatetimePrefix = false
  ) => {
    const params = new URLSearchParams({
      rename_mode: renameMode,
      rename_value: renameValue,
      add_datetime_prefix: String(addDatetimePrefix),
    });
    return `${BASE}/remix/${sessionId}/export/zip?${params.toString()}`;
  },
  exportRemixFolder: (
    sessionId: string,
    output_dir: string,
    overwrite = false,
    rename_mode = 'none',
    rename_value = '',
    add_datetime_prefix = false
  ) =>
    request<{ ok: boolean; output_path: string; written_images: number }>(
      `/remix/${sessionId}/export/folder`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          output_dir,
          overwrite,
          rename_mode,
          rename_value,
          add_datetime_prefix,
        }),
      }
    ),
};
