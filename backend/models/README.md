# Trained models

No trained models ship with this repository. Until you train one, every specialty reports **Coming Soon**
and the API refuses to produce predictions (HTTP 503, `code: coming_soon`).

Each specialty lives in its own folder, produced by `python -m training.train`:

    models/<specialty_id>/model.pt
    models/<specialty_id>/meta.json
    models/<specialty_id>/eval/

Specialty ids: `pneumonia`, `brain_tumor`, `breast_cancer`, `lung_disease`.
