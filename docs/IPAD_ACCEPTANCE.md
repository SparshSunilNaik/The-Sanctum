# iPad acceptance checklist

These checks are for a **physical iPad**. Desktop browsers and WebKit emulation can't confirm touch feel, Apple Pencil pressure, the Safari audio policy, home-screen install or real frame rates. Record the device, iPadOS version and date with the results.

**Reference device:** iPad Pro 11" or 12.9" (M1, 2021), current iPadOS, Safari.

## Setup

1. Open https://sparshsunilnaik.github.io/The-Sanctum/ in Safari, in landscape.
2. Tap **Share → Add to Home Screen**, then launch Sanctum from the home screen. Do every check below in the installed app unless it says otherwise.
3. In **Settings**, turn on **Show frame rate**.

## Front door (sign-in)

- [ ] The first launch shows the front door at dusk, with the sign-in card on the left.
- [ ] Tapping **ID** brings up the keyboard. Nothing auto-capitalises or auto-corrects, the page does not zoom, and the card stays visible above the keyboard.
- [ ] A wrong password shakes the card, says it isn't the key and clears the field. After three tries there is a short wait.
- [ ] The right ID and password: the door swings open, the camera walks through, **Welcome home** fades in and out, and you arrive where you last were.
- [ ] iPad Keychain offers to save the password, and fills it next time.
- [ ] Force-quit and relaunch from the home screen: you get **Welcome back** and **Enter**, not the form.
- [ ] **Settings → Lock the door and sign out of this device** returns to the locked door.
- [ ] With Reduce Motion on, entering is a fade, not a swing and flight.
- [ ] Airplane Mode after one signed-in launch: the door still opens.

## Install and offline

- [ ] It launches full-screen with no Safari UI, in either orientation, and the content is clear of the rounded corners and home indicator.
- [ ] The home-screen icon is the Sanctum mark, not a screenshot.
- [ ] With Airplane Mode on, force-quit and relaunch: the house still loads.
- [ ] After a new deploy, relaunching twice shows the new version.

## Touch and movement

- [ ] Dragging anywhere turns the view smoothly, with no page scroll, rubber-banding or text selection.
- [ ] The joystick (bottom left) walks forward, back and sideways, and releasing it stops you.
- [ ] Walking into walls, glass and furniture slides along them and never goes through.
- [ ] Tapping the floor across a room walks there through the doorways.
- [ ] Tapping an object (fireplace, turntable, shelves, computer, pendulum, journal, sketchbook) walks to it and opens its panel.
- [ ] Tapping the sofa, reading chair or terrace lounger sits you down, and moving the joystick stands you up.
- [ ] Pinching does not zoom the page, and a two-finger swipe does not navigate back.
- [ ] Every button can be hit with a thumb at the edges without mis-taps (targets are at least 44 pt).

## Navigation

- [ ] **Rooms** flies to each of the seven spaces through the doors, never through walls.
- [ ] The floor plan's arrow matches where you are and which way you face.
- [ ] **In the <room>** lists that room's objects, and tapping one goes to it.
- [ ] With iPadOS **Settings → Accessibility → Motion → Reduce Motion** on, room changes are a fade, not a flight.

## Atmosphere

- [ ] Morning, afternoon, sunset and night each look distinct and the change blends smoothly. Night interiors are warm, not black.
- [ ] **Follow my clock** matches the time of day.
- [ ] Rain is visible through every window and on the terrace, and it does not fall indoors. Choosing snow turns rain off.
- [ ] Fog and wind change the view: haze, and swaying pines.

## Sound

- [ ] After **Enter**, the ambience plays: wind, plus birds by day and crickets at night.
- [ ] Sound plays with the hardware silent switch or Silent Mode either on or off. Record which: Safari mutes Web Audio in some silent configurations.
- [ ] Walking toward the fire raises the crackle.
- [ ] The turntable starts and stops music, and changes mood.
- [ ] Master, ambience and music volumes all work, and mute is instant.
- [ ] Return to the app after switching away: audio resumes without a reload.

## Fireplace

- [ ] **Let it die down** fades the flames, light and sound. **Light the fire** brings them back.
- [ ] The fire state survives a relaunch.

## Comfort

- [ ] **Rest** (moon in the dock, or *Rest here* in a seat): every control leaves. One tap shows *Return* for a few seconds.
- [ ] With *Fade controls when still* on, the dock fades after about 30 seconds without touching, and returns on the next touch.
- [ ] Seats: sitting, *Rest here*, and *Stand up* all work; the view settles without a jolt.
- [ ] Steam rises from the mug and kettle; the fire has three sizes.
- [ ] Turn the iPad to portrait: the house, the dock and every panel fit and stay usable. Turn back: nothing is lost.
- [ ] With Reduce Motion on in iPadOS, flights become fades and nothing swings or bobs.

## Studio (Apple Pencil)

- [ ] The pen line gets lighter and heavier with Pencil pressure; the pencil tool shows grain; marker and highlighter look as named.
- [ ] Resting your palm while drawing leaves no marks. A finger pans and pinches by default; switch fingers to *draw* and they draw.
- [ ] Two-finger tap undoes, three-finger tap redoes.
- [ ] Lines follow fast strokes without lag or gaps, also when zoomed far in or out.
- [ ] Shapes, connectors (move a shape: its connector follows), text, and a picture from Photos all work. Select, move, restyle and delete them.
- [ ] Layers: add, hide, lock and reorder. Papers change the background.
- [ ] Export a PNG to Files or Photos, and a project file; import that file as a new canvas.
- [ ] Close it: the latest canvas shows on the desk. Relaunch: everything is still there.

## Journal (bedroom)

- [ ] Type a page with the on-screen keyboard; switch to *Draw* and write over it with the Pencil.
- [ ] Add pages, a picture, tags and a bookmark. Try cream, white and night paper (ink stays readable on night).
- [ ] Search, the Marked filter, tags and the calendar find entries. Reading mode turns pages without editing.
- [ ] Export one entry and the whole journal as HTML; open it in Files. Delete asks first.

## Memory wall (living room)

- [ ] *Hang a few examples*: they appear on the stone wall as framed pieces and pinned notes. *Take down examples* removes all of them.
- [ ] Add a photo and a Polaroid from Photos; add a note, a quote, a letter and a milestone.
- [ ] Tap a piece on the wall: it opens up close with its date and story; the arrows step along the wall.
- [ ] *Arrange*: drag pieces, pinch to size and turn, change frames and paper colours, write a note by hand, replace a photo, take one down (it asks first). *Done*: the 3D wall matches.
- [ ] Relaunch: the wall is as you left it.

## Workspace (study computer)

- [ ] Projects: create one, add tasks, drag cards between To do, Doing and Done with a finger, and with the Pencil. The arrows move cards too. Switch to the list.
- [ ] Add milestones, notes and a repository (`owner/repo` becomes a GitHub link that opens in Safari).
- [ ] Archive a project, find it under *Archived*, delete it (it asks first).
- [ ] Applications: add one with every field and an interview. Search, filter by status, sort.
- [ ] Import a CSV from another tracker (Files); export CSV and open it in Numbers.
- [ ] The desk shows upcoming tasks, interviews and follow-ups; tapping one opens it.
- [ ] Notes and links save; links open in Safari.
- [ ] Focus timer: start, pause, resume, stop. Let a short one finish while walking around the house: a soft chime and a note.

## Other objects

- [ ] **Library:** add, finish and remove books, and the list persists.
- [ ] **Pendulum:** change the length and gravity, then release. The measured period is within about 1% of the prediction for small angles.

## Data

- [ ] **Settings → Your data** shows space used, picture size, counts, and whether this is Safari or the Home Screen app.
- [ ] **Export backup** saves `sanctum-backup-YYYY-MM-DD.json` to Files.
- [ ] Turn on *Lock the backup*, enter a passphrase twice, export: the `.locked.json` file opens as unreadable text in Files.
- [ ] **Restore** the locked file: a wrong passphrase is refused; the right one shows what the file holds; with *Save a backup of what is here first* on, a copy downloads, then everything comes back after the reload.
- [ ] Each *Export one thing* button saves its file(s).
- [ ] **Protect storage** reports that storage is protected, or says the browser declined (then keep backups).
- [ ] Safari tab vs Home Screen: confirm things made in one do not appear in the other, and that a backup moves them across.

## Performance

Read the frame-rate overlay after 10 seconds in each spot:

| Spot | Quality | FPS | Draws | Notes |
| --- | --- | --- | --- | --- |
| Living room, sunset | auto → ? | | | |
| Terrace facing the valley, sunset | | | | |
| Terrace, snow + fog | | | | |
| Library at night | | | | |
| Flight: library → workshop | | | | |
| Studio open (3D paused) | | | | |
| Living room with 10+ memories hung | | | | |
| Workspace open (3D paused) | | | | |

- [ ] With quality on **auto**, it settles on a tier and holds about 60 fps without flickering between tiers.
- [ ] Forcing **High** still gives about 60 fps in the living room. Note any spot where it doesn't.
- [ ] After 15 minutes of use the device is warm, not hot, and the frame rate has not dropped. If it has, note the tier.
