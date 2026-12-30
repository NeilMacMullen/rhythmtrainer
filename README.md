# Rhythm Trainer

Open `index.html` in a modern browser to generate a practice sheet of 32 bars in
4/4. Cross noteheads are muted notes, with durations and rests notated down to
sixteenth notes. Ties join notes into one held sound without another attack;
notes are beamed across rests within a beat to make the grouping easier to see.
Some gaps between generated attacks are held rather than rested.
Move the syncopation slider to change the balance of on- and off-beat notes,
or select **Generate new rhythms** for a fresh sheet. The sheet can also be
printed from your browser. No installation or internet connection is required.

Notation is rendered with the locally bundled VexFlow 5.12.0. Its license and
the bundled font and dependency notices are in `vendor/vexflow/`. To run the
tests, use `npm test` with Node.js; the checked-in bundle is used offline.