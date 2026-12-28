# موقع عيادة الدكتور علي النوري

Static Arabic website. The ready-to-host files are in `public/`.

- Clinic details (phone, WhatsApp, map, Facebook, hours, jobs): `site.config.mjs`
- Page text: `build.mjs`
- Styling: `public/assets/style.css`

After editing the config or the text, regenerate the pages (needs Node.js, no dependencies):

```bash
node build.mjs
```

Details left as `null` in the config appear as "coming soon" and have no link.

## Hosting on Railway

`Staticfile` tells Railway to serve `public/` as a static site. No build step or variables are needed.
