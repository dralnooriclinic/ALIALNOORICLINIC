# موقع عيادة الدكتور علي النوري

Arabic clinic website with a dashboard at `/admin` for editing everything. Node.js 22+, no dependencies.

- `server.mjs`: serves the site, the dashboard and its API
- `render.mjs`: builds the pages from the content
- `schema.mjs`: every editable field (drives both the dashboard forms and server validation)
- `fonts.mjs`: the self-hosted fonts offered in the dashboard
- Pages added in the dashboard live in `content.custom`; `content.menu` holds the order and placement of all pages
- `content.default.mjs`: starting content, used until the first publish
- `admin/`: the dashboard; `public/assets/`: styles, fonts, logo

```bash
npm test
```

```bash
ADMIN_SETUP_CODE=local-setup-code npm start
```

## Storage

The volume holds plain JSON files, written atomically: `content.json` (published), `draft.json` (autosaved, not yet published), `history/` (previous versions), `auth.json` and `uploads/`.

## Hosting on Railway

- **Volume** mounted at `/data`: holds the content, history, uploaded logo and login. Without it, edits are lost on every deploy.
- **`ADMIN_SETUP_CODE`** (12+ characters): used once at `/admin` to create the password. If the password is forgotten, set a new code here and use it to choose another one.
- Run a single replica.

Content edited in the dashboard lives on the volume, not in this repository. After the first publish, changes to `content.default.mjs` do not affect the live site.
