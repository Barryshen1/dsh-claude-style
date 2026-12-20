import AppKit

guard let mark = NSImage(contentsOfFile:CommandLine.arguments[1]) else { fatalError("Cannot read DeepSeek mark") }
let folder = URL(fileURLWithPath:CommandLine.arguments[2])
for size in [16, 32, 128, 256, 512] {
    for scale in [1,2] {
        let pixels = size * scale
        let canvas = NSBitmapImageRep(bitmapDataPlanes:nil, pixelsWide:pixels, pixelsHigh:pixels, bitsPerSample:8,
            samplesPerPixel:4, hasAlpha:true, isPlanar:false, colorSpaceName:.deviceRGB, bytesPerRow:0, bitsPerPixel:0)!
        let side = CGFloat(pixels)
        let tile = NSRect(x:side * 0.09,y:side * 0.09,width:side * 0.82,height:side * 0.82)
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:canvas)
        NSColor(srgbRed:77/255,green:107/255,blue:254/255,alpha:1).setFill()
        NSBezierPath(roundedRect:tile,xRadius:side * 0.19,yRadius:side * 0.19).fill()
        let height = side * 0.60 * 17.04 / 23.16
        let box = tile.insetBy(dx:side * 0.11,dy:(tile.height - height) / 2)
        let mask = NSImage(size:box.size)
        mask.lockFocus()
        let frame = NSRect(origin:.zero,size:box.size)
        mark.draw(in:frame)
        NSColor.white.setFill()
        frame.fill(using:.sourceAtop)
        mask.unlockFocus()
        mask.draw(in:box)
        NSGraphicsContext.restoreGraphicsState()
        let filename = "icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
        try canvas.representation(using:.png,properties:[:])!.write(to:folder.appendingPathComponent(filename))
    }
}
