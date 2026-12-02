# MedVision AI — See Beyond The Image.

Explainable medical-imaging decision-support platform: React + Three.js frontend, FastAPI + PyTorch backend, PostgreSQL, real Grad-CAM.

> **Research and decision-support only. Not a medical device. Not clinically validated.**

## Honesty rules built into the code
- **No trained model ships with this repo.** Until you train one, every specialty shows **Coming Soon** and the API returns HTTP 503 instead of a prediction.
- **Demo mode never fabricates a diagnosis.** It only runs validation + preprocessing ("pipeline check") and is labelled as such everywhere, including the PDF.
- Dashboard numbers come from stored analyses; model metrics come only from `meta.json` written by the training script after evaluating a held-out test split.
- The landing-page example result is labelled *demonstration data*.

## Structure
```
backend/
  app/            FastAPI app (routes/, ai/, models.py, registry.py, reports.py)
  app/ai/         preprocess (OpenCV), model factory, Grad-CAM, inference service
  training/       train.py, explore_dataset.py
  models/<id>/    model.pt + meta.json per specialty
frontend/src/     pages/, components/ (HeroScene = React Three Fiber), lib/
docker-compose.yml
```

## Quick start (Docker)
```bash
cp backend/.env.example backend/.env     # set SECRET_KEY: openssl rand -hex 32
docker compose up --build
```
App: http://localhost:5173 · API docs: http://localhost:8000/docs

## Local development
```bash
# backend (SQLite fallback if DATABASE_URL is unset)
cd backend && pip install -r requirements.txt && uvicorn app.main:app --reload
# frontend
cd frontend && npm install && npm run dev
```

## Train a specialty model
1. Download a public dataset with a licence that permits your use; arrange as `data_dir/<class>/*.png`.
2. Explore: `python -m training.explore_dataset /data/chest_xray`
3. Train:
```bash
python -m training.train --specialty pneumonia --data-dir /data/chest_xray \
  --arch efficientnet_b0 --epochs 15 --patient-regex '^(person\d+)_' \
  --dataset-name "Kermany Chest X-Ray (CC BY 4.0)"
```
`--patient-regex` (one capture group) enables **patient-level splitting**. Without it the script warns that leakage cannot be excluded.
Specialty ids: `pneumonia`, `brain_tumor`, `breast_cancer`, `lung_disease` (classes for `lung_disease` come from your dataset's folders).
The API picks the new model up on restart.

## Add a new specialty
Add one `SpecialtyDef` in `backend/app/registry.py`, train a model with that id. No other code changes.

## Roles
Researcher / Medical Professional (self-register), Administrator (promoted by an admin; create the first one by updating the `role` column of a user in PostgreSQL: `UPDATE users SET role='administrator' WHERE email='you@x.com';`).

## Privacy notes
Use pseudonymous patient IDs only. Uploaded files are converted to PNG; the original (including DICOM headers) is **not** stored. Analyses are visible only to their owner and administrators. For real clinical data you additionally need encryption at rest, TLS, audit logging, and regulatory review (HIPAA/GDPR).

## Known limitations
- Grad-CAM shows what influenced the model, not confirmed disease location.
- Metrics from a single dataset split are not clinical validation.
- DICOM files are previewed after analysis (browsers cannot render DICOM).
- JWT logout is client-side; there is no server-side token revocation yet.
- Contact-form messages are stored in the DB; no email is sent.
