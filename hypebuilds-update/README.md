# Hypebuilds

Live at https://hypebuilds.org

Every time you push to GitHub, the site rebuilds itself. Your original photos stay
exactly as they are; the build makes small, fast copies for the web.

## Add a photo

1. Copy the photo into `assets/images` (png, jpg or webp, any size).
2. Commit and push in GitHub Desktop.
3. Wait about two minutes. It appears at the end of the home page and in the Index.

New photos get a title made from the file name (`my_new_build.png` becomes "My New Build").
To give it a real title, see below.

## Change a title, caption or order

Open `projects.json`. Each build is one line:

```json
{ "file": "frankfurt_facade.png", "title": "Frankfurt Façade", "type": "Urban / Street", "span": "full" }
```

- `title` and `type` are the caption under the photo.
- `span` is how wide it sits on the home page: `"full"` (edge to edge), `"inset"` (slightly narrower),
  or `"half"` (two `half` builds next to each other in a row).
- `"featured": false` keeps a build off the home page. It still shows in the Index.
- `"note": "A sentence or two about the build."` adds a short description under the caption.
- Builds appear in the order they are listed. Move a line up or down to reorder.

Put the new photo's line in the list when you want to control where it goes.
Mind the commas: every line ends with a comma except the last one.

## Remove a photo

Delete the file from `assets/images` and push. You can leave its line in `projects.json`;
the build skips anything whose photo is missing.

## Change the big photo at the top

In `projects.json`, change the `"hero"` line to another file name.

## Change the About text

In `projects.json`, edit the `"about"` lines near the top.

## Files

- `assets/images/` your original photos
- `projects.json` titles, order, captions, About text
- `src/style.css` colors and fonts (the cream color is `--bg` at the top)
- `build.mjs` the script GitHub runs to make the site
- `.github/workflows/deploy.yml` tells GitHub to run it on every push
