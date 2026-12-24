// Keeps mpv as a picture-in-picture window in the bottom-right corner of its
// screen, the same spot as the Zen PiP rule in kwinrulesrc, but at the video's
// own aspect ratio: the window is scaled to fit a 600x337 box instead of being
// forced to that exact size.
//
// A window rule cannot do this. It can only force one exact size, and a forced
// position is a top-left corner, which is wrong once the height varies. So the
// mpv rule sets no position or size and this script owns the geometry.
//
// Keep the box in step with autofit in config/mpv/mpv.conf, which makes mpv
// open at the right size so the script only has to move it.

var BOX_W = 600;
var BOX_H = 337;
var SLACK = 4;

// Size each window was last scaled from. If mpv comes back at that size again
// it has refused the resize, and asking again would loop.
var scaledFrom = {};

function place(w) {
    // Fullscreen is left alone, and so is a move or resize in progress.
    if (w.fullScreen || w.move || w.resize) return;
    var g = w.frameGeometry;
    if (g.width <= 0 || g.height <= 0) return;
    // Going fullscreen, the window reaches screen size before w.fullScreen
    // turns true, so a screen-sized window is treated as fullscreen too.
    var area = workspace.clientArea(KWin.ScreenArea, w);
    if (g.width >= area.width && g.height >= area.height) return;

    var id = String(w.internalId);
    var from = g.width + "x" + g.height;
    var width = g.width;
    var height = g.height;
    // mpv rounds a requested size to the exact aspect ratio, so it lands a
    // pixel or two inside the box. That counts as fitting.
    var fits = width <= BOX_W && height <= BOX_H &&
        (BOX_W - width <= SLACK || BOX_H - height <= SLACK);
    if (!fits && scaledFrom[id] !== from) {
        var scale = Math.min(BOX_W / width, BOX_H / height);
        scaledFrom[id] = from;
        width = Math.round(width * scale);
        height = Math.round(height * scale);
    }

    var x = area.x + area.width - width;
    var y = area.y + area.height - height;
    if (g.x === x && g.y === y && g.width === width && g.height === height) return;
    w.frameGeometry = { x: x, y: y, width: width, height: height };
}

function watch(w) {
    if (!w.normalWindow || String(w.resourceClass) !== "mpv") return;
    w.frameGeometryChanged.connect(function () { place(w); });
    w.fullScreenChanged.connect(function () { place(w); });
    w.closed.connect(function () { delete scaledFrom[String(w.internalId)]; });
    place(w);
}

workspace.windowAdded.connect(watch);
workspace.windowList().forEach(watch);
