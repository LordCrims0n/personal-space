# Personal Space

A walkable home for crawlers in Foundry VTT 14, on the CrawlSpace system. Made for the Dungeon Crawler Crimson campaign.

**AI-created with Claude. This is LordCrims0n's own creation for personal use, and it is not monetized in any way.**

## Install
In Foundry Setup, choose Add-on Modules → Install Module and paste:

`https://raw.githubusercontent.com/LordCrims0n/personal-space/main/module.json`

## Use
1. Open the **Personal Space** button (house icon) in the Token controls.
2. **GM:** press **Give Apartment** for each crawler. The home scene is built by itself.
3. **GM:** press **Open Personal Space** when the party reaches a saferoom.
4. **Players:** press the same button, then **Enter**. Walk onto a door square to use it. Walk onto EXIT, or press **Exit**, to go back.

- Entering and exiting need a GM online. Walking between rooms doesn't.
- CrawlSpace's bonuses come from the space you're standing in.
- Leaving the party removes your door, not your apartment.
- **Rebuild** redraws everything the module made. Things you added by hand are kept.

## Decorating
Players press **Decorate** in the Personal Space window while standing in a room they can edit. A GM can decorate any room.

- Pick furniture, then click the floor. Drag to move. **R** turns, **Delete** removes, **Ctrl+Z** undoes, and holding **Shift** places freely.
- Owners edit their apartment, the party edits the Commons, and guests can be invited to enter or to decorate.
- Changes save right away. They show up on the map while a GM is online.
- Double-click a stash to open it. Resetting a room or removing the stash furniture never touches what's inside.

## Tests
`npm test`
