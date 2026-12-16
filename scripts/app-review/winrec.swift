import AppKit
import ScreenCaptureKit
import AVFoundation
// winrec <windowId> <seconds> <out.mov> : yalnız verilen pencereyi kaydeder (başka pencere görüntüye girmez)
@available(macOS 15.0, *)
final class D: NSObject, SCRecordingOutputDelegate, SCStreamDelegate {
  func recordingOutput(_ r: SCRecordingOutput, didFailWithError e: Error) { print("hata", e) }
  func stream(_ s: SCStream, didStopWithError e: Error) { print("durdu", e); fflush(stdout); DispatchQueue.global().asyncAfter(deadline: .now() + 1) { exit(3) } }
}
let _ = NSApplication.shared; NSApplication.shared.setActivationPolicy(.prohibited)
let a = CommandLine.arguments
if #available(macOS 15.0, *) {
  let c = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false)
  guard let w = c.windows.first(where: { $0.windowID == UInt32(a[1])! }) else { print("pencere yok"); exit(1) }
  let f = SCContentFilter(desktopIndependentWindow: w); let g = SCStreamConfiguration()
  g.width = Int(w.frame.width * 2); g.height = Int(w.frame.height * 2); g.showsCursor = false
  g.minimumFrameInterval = CMTime(value: 1, timescale: 30); g.capturesAudio = false
  let d = D(); let s = SCStream(filter: f, configuration: g, delegate: d)
  let rc = SCRecordingOutputConfiguration(); rc.outputURL = URL(fileURLWithPath: a[3]); rc.outputFileType = .mov
  let o = SCRecordingOutput(configuration: rc, delegate: d)
  try s.addRecordingOutput(o); try await s.startCapture(); print("başladı", Date().timeIntervalSince1970)
  try await Task.sleep(for: .seconds(Double(a[2])!)); try await s.stopCapture(); print("bitti")
}
