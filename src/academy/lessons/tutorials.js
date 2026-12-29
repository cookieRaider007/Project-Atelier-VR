/*
 Program A: learning the app. Every task completes on a real event from the studio.
 task: { text, xr (text used in the headset, controllers), hand (hand tracking), ev:[event, count, filter], tip }
*/
const T = (title, mins, goals, intro, tasks, o = {}) => ({ title, mins, goals, intro, tasks, ...o });
const t = (text, ev, o = {}) => ({ text, ev, ...o });
export const TUTORIALS = [
  T('Welcome to Atelier VR', 4, ['Find your way around the studio', 'Reset your position at any time'], 'This is your studio. The canvas stands on the easel in front of you. Below it are your paints, brushes and palette.', [
    t('Look around: drag on an empty part of the room.', ['look', 1], { xr: 'Look slowly to your left and right.' }),
    t('Move closer to the easel with the mouse wheel, or pinch on a touchscreen.', ['zoom', 1], { xr: 'Squeeze the grip near the canvas and move the easel a little.', xev: ['grab', 1, 'easel'], hand: 'Pinch the edge of the canvas and move the easel a little.' }),
    t('Pick any brush from the rack on the desk by clicking it.', ['pick', 1], { xr: 'Touch a brush in the rack and squeeze the grip to pick it up.', hand: 'Pinch a brush in the rack to pick it up.' }),
    t('Paint is squeezed onto the wooden palette. Click any tube to add some.', ['squeeze', 1], { xr: 'Touch a paint tube and pull the trigger to add paint to your palette.', hand: 'Pinch a paint tube to add paint to your palette.' }),
    t('The water jar and the cloth clean your brush. Click the jar.', ['clean', 1], { xr: 'Dip the brush in the water jar and move it around.' }),
    t('Lost your place? Press Reset view in the Studio menu.', ['recenter', 1], { xr: 'Lost your place? Open the menu and choose Recenter.' })]),
  T('Holding tools', 4, ['Pick up, turn and exchange tools'], 'You always have one tool in hand. The brush keeps its paint while it rests in the rack.', [
    t('Pick the Round Brush.', ['pick', 1, 'round'], { xr: 'Pick up the Round Brush. Its name appears when you touch it.' }),
    t('Turn the brush with Q and E, or with the Brush angle slider.', ['rotate-tool', 1], { xr: 'Turn your wrist and watch the bristles turn with it.' }),
    t('Choose a different brush.', ['pick', 2]),
    t('Change your painting hand in Settings, Comfort. Then change it back if you like.', ['hand', 1], { optional: true }),
    t('Pick the Palette Knife.', ['pick', 1, 'knife'])]),
  T('Loading paint', 4, ['Put paint on the palette', 'Load a brush by touching it'], 'Paint has to be on the brush before it can be on the canvas.', [
    t('Squeeze two different paints onto the palette.', ['squeeze', 2, 'distinct:pigment']),
    t('Pick a Filbert or Flat Brush.', ['pick', 1, 'filbert|flat|bright']),
    t('Rub the brush in one of the paint piles.', ['stroke', 1, 'palette']),
    t('Look at the bristles: they carry the color you picked up. Make one mark on the canvas.', ['stroke', 1, 'canvas'])]),
  T('Your first brushstroke', 5, ['Touch, drag, press and turn'], 'A brushstroke has a beginning, a middle and an end. Go slowly.', [
    t('Load some paint, then just touch the canvas once.', ['stroke', 1, 'canvas']),
    t('Make a short stroke.', ['stroke', 1, 'canvas&len>0.04']),
    t('Make a long stroke across the canvas.', ['stroke', 1, 'canvas&len>0.35']),
    t('Hold Shift for a light touch, or press harder with a pen. Make one light stroke.', ['stroke', 1, 'canvas&p<0.4'], { xr: 'Make one light stroke: let the tip barely touch.' }),
    t('Now a firm one. Use the Pressure slider if you have a mouse.', ['stroke', 1, 'canvas&p>0.62'], { xr: 'Now press firmly: push the bristles into the canvas, or pull the trigger.' }),
    t('Turn a flat brush so the thin edge leads, and make a line.', ['stroke', 3, 'canvas'])]),
  T('Mixing colors', 5, ['Mix on the palette', 'Make green, then lighten it'], 'Real pigments absorb light, so yellow and blue make green. Mixing here behaves the same way.', [
    t('Squeeze Lemon Yellow onto the palette.', ['squeeze', 1, 'lemon|cadyellow']),
    t('Squeeze a blue: Cobalt or Ultramarine.', ['squeeze', 1, 'cobalt|ultramarine|cerulean|phthaloblue']),
    t('Drag yellow into blue with a brush or knife, and work them together until you see green.', ['stroke', 3, 'palette'], { check: { hue: [75, 170], where: 'palette' } }),
    t('Squeeze Titanium White and mix some in to make a pale green.', ['squeeze', 1, 'titanium|zinc']),
    t('Paint a patch of your green on the canvas.', ['stroke', 1, 'canvas'])]),
  T('Cleaning the brush', 3, ['Rinse and wipe between colors'], 'A dirty brush turns every mixture grey. Clean it whenever you change color.', [
    t('Load a strong color.', ['stroke', 1, 'palette']), t('Click the water jar to rinse the brush.', ['rinse', 1], { xr: 'Swirl the brush in the water jar.' }),
    t('Click the cloth to wipe it dry.', ['wipe', 1], { xr: 'Drag the bristles across the cloth.' }), t('Load a new color and check that it is pure.', ['stroke', 1, 'palette'])]),
  T('Blending', 4, ['Blend wet paint on the canvas'], 'Oil paint stays wet, so two colors can be blended after they are on the canvas.', [
    t('Paint a thick stroke in one color.', ['stroke', 1, 'canvas&len>0.12']), t('Paint a second color right beside it, touching.', ['stroke', 1, 'canvas&len>0.12']),
    t('Pick the Soft Blending Brush.', ['pick', 1, 'blender|mop']), t('Stroke lightly back and forth across the join.', ['stroke', 3, 'canvas'])]),
  T('Palette knife', 4, ['Spread, mix and scrape with a knife'], 'A knife mixes faster than a brush and leaves smooth, thick paint.', [
    t('Pick the Palette Knife.', ['pick', 1, 'knife']), t('Scoop and mix paint on the palette.', ['stroke', 2, 'palette']), t('Spread it on the canvas.', ['stroke', 2, 'canvas']),
    t('Pick the Scraping Tool and scratch a line through the wet paint.', ['pick', 1, 'scraper']), t('Scrape once.', ['stroke', 1, 'canvas'])]),
  T('Easel setup', 4, ['Adjust height, distance and tilt', 'Lock the easel'], 'Set the easel so you can sit upright with a relaxed shoulder. The center of the canvas should be near eye level.', [
    t('Open Studio, then Easel. Change the height.', ['easel', 1, 'height']), t('Change the distance.', ['easel', 1, 'distance']), t('Change the tilt.', ['easel', 1, 'tilt']), t('Lock the easel so it cannot move by accident.', ['easel', 1, 'lock']), t('Unlock it again.', ['easel', 1, 'lock'])]),
  T('Layers and undo', 4, ['Work without fear', 'Use layers'], 'You can take back any stroke. Layers let you try something without touching what is underneath.', [
    t('Paint one stroke.', ['stroke', 1, 'canvas']), t('Undo it: Ctrl+Z or the Undo button.', ['undo', 1], { xr: 'Undo it with the X button, or Undo in the menu.' }), t('Bring it back with Redo.', ['redo', 1], { xr: 'Bring it back with the Y button.' }),
    t('Open Studio, then Layers. Add a layer.', ['layer', 1, 'add']), t('Paint on the new layer.', ['stroke', 1, 'canvas']), t('Hide the layer to see what was below.', ['layer', 1, 'visible']), t('Show it again.', ['layer', 1, 'visible'])]),
  T('Reference images', 5, ['Show a reference beside or on the canvas'], 'Painters work from references. You can use a built-in picture or your own photo, which never leaves this device.', [
    t('Open Studio, then Reference. Choose a built-in picture.', ['ref', 1, 'load']), t('Turn on Projection to see it on the canvas.', ['ref', 1, 'project']), t('Change the projection strength.', ['ref', 1, 'opacity']), t('Turn on the drawing grid.', ['ref', 1, 'grid']), t('Hide the projection. It is only a guide and is never part of your painting.', ['ref', 1, 'project'])]),
  T('Saving your art', 4, ['Save, export and reopen'], 'Your painting saves itself while you work. You can also name it, export it and find it in the gallery.', [
    t('Make at least one stroke so there is something to save.', ['stroke', 1, 'canvas']), t('Open Save and export. Give the painting a name.', ['name', 1]), t('Press Save now.', ['save', 1]), t('Export a PNG picture.', ['export', 1]), t('Open My Gallery.', ['gallery', 1]), t('Open your painting again.', ['reopen', 1])])
].map((x, i) => ({ id: `A${String(i + 1).padStart(2, '0')}`, n: i + 1, program: 'A', level: 0, skill: null, ...x }));
