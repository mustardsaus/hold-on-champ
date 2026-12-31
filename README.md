# Hold On, Champ
A memory wall for 2027: one to three photos or short videos a day, a few words and a rating, floating in 3D.

- `public/` is the site: plain HTML, CSS and JavaScript, no build step.
- `api/` holds three small Vercel functions: `session` (passcode), `days` (words and ratings) and `file` (photos and videos).
- Everything is kept in one **private** Vercel Blob store: `days.json` and `media/`.

## Settings on Vercel
| Name | What it does |
| --- | --- |
| `WALL_PASSCODE` | Needed. The passcode for adding and changing days, 10 characters or more. Changing it signs out every device. |
| `WALL_PRIVATE` | Optional. `yes` asks for the passcode to look as well. Without it, anyone can look. |
| `WALL_MAX_MB` | Optional. Stops saving past this much storage. 950 by default, just under the free plan's 1 GB. |

The Blob store must be created with **Private** access and connected to the project. Redeploy after changing a setting.

Hand tracking is Google's MediaPipe (Apache-2.0, see `public/hands/LICENSE.txt`). It runs on the visitor's device, and the camera picture is never sent anywhere.
