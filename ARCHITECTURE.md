# Architecture

The Next.js frontend uploads a file to the FastAPI backend, which runs the pipeline below and returns one JSON
result. The frontend displays that result and makes no decisions of its own.

```mermaid
flowchart TD
    A[Upload: JPEG, PNG, WebP or PDF] --> B[Intake<br/>decode, limits, resolution, blur]
    B -- unreadable --> X[Rejected with a reason]
    B --> C[Text<br/>OCR, document type, fields, checksums]
    C --> D[Forensics<br/>JPEG ghosts, heatmap, metadata]
    D --> E[Cross-validation<br/>QR data against printed text]
    E --> F[Scoring<br/>weights, floors, verdict, explanation]
    F --> G[Result shown in the dashboard]
    F --> H[(SQLite history<br/>outcomes and reviews)]
```

## Signals

Each check returns a signal with a status, a risk from 0 to 100, a weight and an optional floor.

| Status | Meaning |
|---|---|
| `pass` | It ran and found nothing wrong |
| `info` | It ran but was inconclusive |
| `warn`, `fail` | It found a problem |
| `skipped` | It could not run, so its weight is left out |

## Scoring

1. Take the weighted average risk of the checks that ran.
2. Raise it to the highest floor. A floor stops one decisive finding, such as a QR mismatch, from being averaged
   away by checks that passed.
3. Add 8 points for each further finding with a floor, because independent problems support each other.

Editing software in the metadata leads to a review on its own, because people also crop and rotate photos in
editors. A failed number rule does the same, because one misread character is enough to break a checksum. Pasted
regions and clear QR mismatches lead to a "forged" verdict, and so do two independent findings.

## How pasted regions are found

Saving a JPEG again at the quality it was last saved with changes it very little. The pipeline re-compresses the
image at many quality levels and looks for one where most blocks barely change, which reveals an earlier save.
Content pasted in after that save does not share it, so it stands out as a connected region.

This needs the final save to be of clearly higher quality than the earlier one. Otherwise the check reports that
it is inconclusive.

The error level heatmap is there to help a reviewer. It does not affect the score, because sharp text is always
bright in it.

## Handling untrusted files

- File type comes from the content, not from the name or the browser.
- Uploads are limited to 10 MB and 40 megapixels, and PDF rendering has a fixed maximum size.
- Aadhaar QR decompression is capped, and XML with a DTD is refused.
- At most two documents are analysed at once.
