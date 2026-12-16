// kullanım: caption <genişlik> <yükseklik> <metin> <çıktı.png>
import AppKit
let a = CommandLine.arguments
let w = Int(a[1])!, h = Int(a[2])!
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
NSColor(white: 0.07, alpha: 1).setFill(); NSRect(x: 0, y: 0, width: w, height: h).fill()
let p = NSMutableParagraphStyle(); p.alignment = .center
let s = NSAttributedString(string: a[3], attributes: [.font: NSFont.systemFont(ofSize: CGFloat(h) * 0.34, weight: .semibold), .foregroundColor: NSColor.white, .paragraphStyle: p])
let box = s.boundingRect(with: NSSize(width: w - 80, height: h), options: [.usesLineFragmentOrigin])
s.draw(with: NSRect(x: 40, y: (CGFloat(h) - box.height) / 2, width: CGFloat(w - 80), height: box.height), options: [.usesLineFragmentOrigin])
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: a[4]))
