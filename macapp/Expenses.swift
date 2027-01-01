// The Mac app: asks for Touch ID, starts the server in server/mac.ts, shows it in a window, and stops it on quit.
import LocalAuthentication
import SwiftUI
import WebKit

@main
struct ExpensesApp: App {
    @NSApplicationDelegateAdaptor private var main: Main

    var body: some Scene {
        Window("Expenses", id: "main") {
            Page(web: main.web).frame(minWidth: 380, minHeight: 500)
        }
        .defaultSize(width: 1200, height: 800)
        .commands {
            CommandGroup(before: .toolbar) {
                Button("Reload") { main.web.reload() }.keyboardShortcut("r")
            }
        }
    }
}

struct Page: NSViewRepresentable {
    let web: WKWebView
    func makeNSView(context: Context) -> WKWebView { web }
    func updateNSView(_: WKWebView, context: Context) {}
}

final class Main: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate {
    let web = WKWebView()
    private let server = Process(), input = Pipe(), output = Pipe()

    func applicationDidFinishLaunching(_: Notification) {
        web.uiDelegate = self
        web.navigationDelegate = self

        // Ask before the server starts: once it runs, any browser on this Mac can open its address.
        Task { @MainActor in
            do {
                if try await LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "open your expenses") { startServer() }
            } catch LAError.userCancel {
                NSApp.terminate(nil)
            } catch {
                fail(error.localizedDescription)
            }
        }
    }

    private func startServer() {
        let log = NSHomeDirectory() + "/Library/Logs/Expenses.log"
        FileManager.default.createFile(atPath: log, contents: nil)
        server.executableURL = URL(fileURLWithPath: "/opt/homebrew/bin/node")
        server.arguments = [Bundle.main.resourcePath! + "/server/mac.js"]
        server.standardInput = input // the server quits when this closes
        server.standardOutput = output
        server.standardError = FileHandle(forWritingAtPath: log)
        server.terminationHandler = { _ in
            DispatchQueue.main.async { self.fail("Open it again. If it still won’t start, the reason is in Library/Logs/Expenses.log in your home folder.") }
        }
        // The server prints its address once it's ready.
        output.fileHandleForReading.readabilityHandler = { handle in
            handle.readabilityHandler = nil
            let line = String(decoding: handle.availableData, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
            guard let url = URL(string: line) else { return }
            DispatchQueue.main.async { self.web.load(URLRequest(url: url)) }
        }
        do { try server.run() } catch { fail("It needs Node. In Terminal, run: brew install node") }
    }

    func applicationWillTerminate(_: Notification) {
        guard server.isRunning else { return }
        server.terminationHandler = nil
        try? input.fileHandleForWriting.close()
        server.waitUntilExit() // so the database is closed properly, even at shutdown
    }

    private func fail(_ why: String) {
        let alert = NSAlert()
        alert.messageText = "Expenses has stopped"
        alert.informativeText = why
        alert.runModal()
        NSApp.terminate(nil)
    }

    // Without this, confirm() always answers no and Delete does nothing.
    func webView(_: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame _: WKFrameInfo) async -> Bool {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        return await alert.beginSheetModal(for: web.window!) == .alertFirstButtonReturn
    }

    // Download CSV
    func webView(_: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        action.shouldPerformDownload ? .download : .allow
    }

    func webView(_: WKWebView, navigationAction _: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_: WKDownload, decideDestinationUsing _: URLResponse, suggestedFilename name: String) async -> URL? {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name
        guard await panel.beginSheetModal(for: web.window!) == .OK, let url = panel.url else { return nil }
        try? FileManager.default.removeItem(at: url) // the panel has already asked about replacing it; WebKit won't overwrite
        return url
    }

    func download(_: WKDownload, didFailWithError error: Error, resumeData _: Data?) {
        if (error as? URLError)?.code != .cancelled { NSApp.presentError(error) }
    }
}
