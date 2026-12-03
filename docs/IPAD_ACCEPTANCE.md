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

- [ ] It launches full-screen with no Safari UI, in landscape, and the content is clear of the rounded corners and home indicator.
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

## Sketchbook (Apple Pencil)

- [ ] The line gets lighter and heavier with Pencil pressure. With a finger it is a steady medium width.
- [ ] Resting your palm while drawing leaves no marks once the Pencil has touched the page.
- [ ] Lines follow fast strokes without lag or dropped segments.
- [ ] Pencil, ink, wash and eraser each behave as named. Undo and redo work.
- [ ] Add a page, turn back, tear out a page (it asks to confirm), and export a PNG to Files or Photos.
- [ ] Close it: the drawing shows on the desk sketchbook.
- [ ] Relaunch: all pages are still there.

## Other objects

- [ ] **Library:** add, finish and remove books, and the list persists.
- [ ] **Journal:** write, close and reopen. The text is saved, and delete asks first.
- [ ] **Pendulum:** change the length and gravity, then release. The measured period is within about 1% of the prediction for small angles.
- [ ] **Computer:** the settings open.

## Data

- [ ] **Settings → Back up** saves a `sanctum-backup-YYYY-MM-DD.json` file to Files.
- [ ] **Restore** from that file brings back the sketches, journal and books, after a confirmation.
- [ ] **Protect storage** reports that storage is protected, or says the browser declined (then keep backups).

## Performance

Read the frame-rate overlay after 10 seconds in each spot:

| Spot | Quality | FPS | Draws | Notes |
| --- | --- | --- | --- | --- |
| Living room, sunset | auto → ? | | | |
| Terrace facing the valley, sunset | | | | |
| Terrace, snow + fog | | | | |
| Library at night | | | | |
| Flight: library → workshop | | | | |
| Sketchbook open (3D paused) | | | | |

- [ ] With quality on **auto**, it settles on a tier and holds about 60 fps without flickering between tiers.
- [ ] Forcing **High** still gives about 60 fps in the living room. Note any spot where it doesn't.
- [ ] After 15 minutes of use the device is warm, not hot, and the frame rate has not dropped. If it has, note the tier.
