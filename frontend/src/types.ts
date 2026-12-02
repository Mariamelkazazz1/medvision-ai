export type Role = "researcher" | "medical_professional" | "administrator";

export interface User { id: number; email: string; full_name: string; role: Role; created_at: string }

export interface Specialty {
  id: string; title: string; modality: string; description: string; input_hint: string;
  accepted_scan_types: string[]; status: "available" | "coming_soon";
  classes: string[]; architecture: string; version: string | null; dataset: string | null;
  metrics: null | { accuracy: number; precision_macro: number; recall_macro: number; f1_macro: number; roc_auc?: number; n_test: number; patient_level_split: boolean };
  suggested_datasets: string[]; demo_mode_available: boolean;
}

export interface Analysis {
  id: number; specialty: string; mode: "model" | "demo"; status: string; patient_id: string | null;
  predicted_class: string | null; is_abnormal: boolean | null; confidence: number | null;
  probabilities: Record<string, number> | null; model_architecture: string | null; model_version: string | null;
  processing_ms: number | null; error: string | null; created_at: string; has_gradcam: boolean; disclaimer: string;
}

export interface Summary {
  total_scans: number; demo_runs: number; normal: number; abnormal: number; avg_processing_ms: number | null;
  specialty_distribution: { specialty: string; id: string; count: number; abnormal: number }[];
  activity: { date: string; count: number }[];
  avg_confidence_by_specialty: { id: string; specialty: string; avg_confidence: number }[];
  model_status: { id: string; title: string; status: string; architecture: string; version: string | null; test_metrics: Specialty["metrics"] }[];
  recent: { id: number; specialty: string; patient_id: string; predicted_class: string | null; confidence: number | null; mode: string; created_at: string }[];
}
