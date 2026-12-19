# Build With Vets

Landing site for Build With Vets. Static HTML, CSS and JavaScript with no build step.

- `index.html`: the page
- `css/site.css`: tokens, layout and the transition
- `js/site.js`: branch data, the split-screen hero and the story cards
- `assets/`: logo, portraits (`*-service.jpg`, `*-site.jpg`) and 8 s clips (`*-clip.mp4`)

## Design

The client chose the Split Screen concept as the page, with the Story Cards image transition.
The hero shows service on the left and the job site on the right. Changing branch wipes the next
picture up over the last one behind a gold edge, the same move the story cards make on hover or tap.

With reduced motion on, nothing autoplays and the job-site stills stand in for the clips.

## Run it

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Before launch

- The two buttons in the gold call-to-action band point at `#`. They need real donation and waitlist links.
- Portraits and clips are AI-generated stand-ins. Replace the files in `assets/` under the same names once real veterans are filmed, then remove the note under the cards and the last sentence of the footer disclaimer.
