export interface Project {
  id: number;
  name: string;
  description: string;
  created_at: string;
  frame_count: number;
  annotation_count: number;
  class_count: number;
}

export interface ClassItem {
  id: number;
  project_id: number;
  name: string;
  color: string;
  class_index: number;
  hotkey: string;
}

export interface MediaSequence {
  id: number;
  project_id: number;
  name: string;
  source_type: string;
  source_path: string;
  fps: number;
  created_at: string;
  frame_count: number;
  annotated_frames: number;
  versions?: string[];
  new_frame_count?: number;
  modified_frame_count?: number;
}

export interface VideoItem {
  id: number;
  project_id: number;
  name: string;
  file_path: string;
  duration: number;
  fps: number;
  total_frames: number;
  width: number;
  height: number;
  processed: number;
  created_at: string;
}

export interface ClipRange {
  id: string;
  start: number;
  end: number;
  label: string;
}

export interface ExtractionJob {
  id: string;
  project_id: number;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  total_frames: number;
  extracted_frames: number;
  message: string;
}

export interface FrameItem {
  id: number;
  project_id: number;
  sequence_id: number;
  frame_index: number;
  filename: string;
  file_path: string;
  width: number;
  height: number;
  split: 'unassigned' | 'train' | 'val' | 'test';
  annotation_count?: number;
  version_tag?: string | null;
  version_status?: 'committed' | 'modified' | 'new';
}

export interface AnnotationBox {
  id?: number;
  localId?: string;
  frame_id: number;
  class_id: number;
  class_name?: string;
  class_color?: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number; // normalized 0..1
  h: number; // normalized 0..1
  track_id: number | null;
  is_keyframe: number;
  interpolated: number;
}

export interface TrackSummary {
  track_id: number;
  class_id: number;
  class_name: string;
  class_color: string;
  frame_count: number;
  keyframe_count: number;
}

export interface AnalyticsData {
  total_frames: number;
  annotated_frames: number;
  unannotated_frames: number;
  unsplit_annotated_frames?: number;
  total_annotations: number;
  class_distribution: {
    class_id: number;
    name: string;
    color: string;
    count: number;
  }[];
  split_distribution: Record<string, number>;
  size_buckets: {
    small: number;
    medium: number;
    large: number;
  };
  avg_box_area: number;
  avg_aspect_ratio: number;
  heatmap: number[][];
}

export interface ImageFilters {
  brightness: number; // 100 default
  contrast: number;   // 100 default
  saturate: number;   // 100 default
  gamma: number;      // 1.0 default
  invert: boolean;
}

export interface VersionDiffSummary {
  added_frames: number;
  modified_frames: number;
  removed_frames: number;
  added_boxes: number;
  removed_boxes: number;
}

export interface VersionClassSplitStat {
  class_id: number;
  name: string;
  color: string;
  train: number;
  val: number;
  test: number;
  unassigned: number;
  total: number;
}

export interface UserAccount {
  id: number;
  username: string;
  created_at: string;
  last_login_at: string;
}

export interface SampleFrameInfo {
  id: number;
  sequence_id: number;
  filename: string;
}

export interface DatasetVersion {
  id: number;
  project_id: number;
  version_name: string;
  description: string;
  created_by?: string;
  frame_count: number;
  box_count: number;
  split_counts: Record<string, number>;
  class_split_distribution?: VersionClassSplitStat[];
  sample_frame?: SampleFrameInfo | null;
  created_at: string;
  diff_vs_prev?: VersionDiffSummary;
}

export interface VersionsListResponse {
  versions: DatasetVersion[];
  workspace_diff: VersionDiffSummary;
  workspace_frames: number;
  workspace_boxes: number;
  unsaved_split_counts?: Record<string, number>;
  unsaved_class_split_distribution?: VersionClassSplitStat[];
  unsaved_sample_frame?: SampleFrameInfo | null;
}

// Standalone Dataset Remixer Types
export interface RemixBox {
  class_id: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

export interface RemixClassItem {
  id: number;
  name: string;
  color: string;
  box_count: number;
  image_count: number;
}

export interface RemixImageItem {
  id: string;
  filename: string;
  stored_name: string;
  split: 'train' | 'val' | 'test' | 'unassigned';
  width: number;
  height: number;
  boxes: RemixBox[];
}

export interface RemixSessionSummary {
  session_id: string;
  name: string;
  source_type: string;
  source_path: string;
  created_at: string;
  image_count: number;
  box_count: number;
  empty_image_count: number;
  class_count: number;
  splits: Record<string, number>;
}

export interface RemixSessionDetail extends RemixSessionSummary {
  classes: RemixClassItem[];
  images: RemixImageItem[];
}

export interface RemixClassMappingInput {
  source_id: number;
  action: 'keep' | 'remap' | 'delete';
  target_id?: number;
  target_name?: string;
  color?: string;
}
