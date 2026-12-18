// Hearth — a very small native shell around the local server.
// It starts Node, waits for the journal, and shows it in a WKWebView.

import Cocoa
import WebKit

let baseURL = "http://127.0.0.1:5188"

func note(_ message: String) {
    let path = NSHomeDirectory() + "/Library/Logs/Hearth.log"
    if !FileManager.default.fileExists(atPath: path) {
        FileManager.default.createFile(atPath: path, contents: nil)
    }
    guard let handle = FileHandle(forWritingAtPath: path) else { return }
    handle.seekToEndOfFile()
    if let data = "[shell] \(Date()) \(message)\n".data(using: .utf8) {
        handle.write(data)
    }
    try? handle.close()
}

func projectDirectory() -> String? {
    guard let url = Bundle.main.url(forResource: "hearth-path", withExtension: "txt"),
          let raw = try? String(contentsOf: url, encoding: .utf8) else { return nil }
    let path = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    return path.isEmpty ? nil : path
}

func findNode() -> String? {
    let fm = FileManager.default
    var candidates = ["/usr/local/bin/node", "/opt/homebrew/bin/node", "/usr/bin/node"]
    let nvm = NSHomeDirectory() + "/.nvm/versions/node"
    if let versions = try? fm.contentsOfDirectory(atPath: nvm) {
        for version in versions.sorted().reversed() {
            candidates.append("\(nvm)/\(version)/bin/node")
        }
    }
    return candidates.first { fm.isExecutableFile(atPath: $0) }
}

func checkHealth(_ done: @escaping (Bool) -> Void) {
    guard let url = URL(string: baseURL + "/api/health") else { return done(false) }
    var request = URLRequest(url: url)
    request.timeoutInterval = 1.2
    URLSession.shared.dataTask(with: request) { _, response, _ in
        let ok = (response as? HTTPURLResponse)?.statusCode == 200
        DispatchQueue.main.async { done(ok) }
    }.resume()
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var webView: WKWebView!
    var server: Process?
    var startedServer = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        note("launched")
        buildMenu()

        guard let dir = projectDirectory() else {
            alert("Hearth cannot find its folder", "The launcher was built before the project moved. Run scripts/build-app.sh again.")
            NSApp.terminate(nil)
            return
        }

        let rect = NSRect(x: 0, y: 0, width: 1440, height: 900)
        window = NSWindow(
            contentRect: rect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Hearth"
        window.minSize = NSSize(width: 900, height: 620)
        window.backgroundColor = NSColor(srgbRed: 12 / 255, green: 22 / 255, blue: 19 / 255, alpha: 1)

        let configuration = WKWebViewConfiguration()
        webView = WKWebView(frame: .zero, configuration: configuration)
        webView.uiDelegate = self
        webView.navigationDelegate = self
        window.contentView = webView
        window.setFrameAutosaveName("HearthMainWindow")
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        checkHealth { [weak self] healthy in
            guard let self else { return }
            if healthy {
                note("server already running")
                self.load()
                return
            }
            guard let node = findNode() else {
                self.alert("Hearth needs Node", "Install Node 24 or newer, then open Hearth again. Your journal is safe; it is just a database file.")
                return
            }
            self.startServer(node: node, directory: dir)
            self.poll(attemptsLeft: 200)
        }
    }

    func startServer(node: String, directory: String) {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: node)
        process.arguments = ["--disable-warning=ExperimentalWarning", "server/index.js"]
        process.currentDirectoryURL = URL(fileURLWithPath: directory)
        var environment = ProcessInfo.processInfo.environment
        environment["HEARTH_PARENT_PID"] = String(ProcessInfo.processInfo.processIdentifier)
        process.environment = environment

        let logPath = NSHomeDirectory() + "/Library/Logs/Hearth.log"
        if !FileManager.default.fileExists(atPath: logPath) {
            FileManager.default.createFile(atPath: logPath, contents: nil)
        }
        if let handle = FileHandle(forWritingAtPath: logPath) {
            handle.seekToEndOfFile()
            process.standardOutput = handle
            process.standardError = handle
        }

        do {
            try process.run()
            server = process
            startedServer = true
            note("started node on port 5188")
        } catch {
            alert("Hearth did not start", "\(error.localizedDescription)\n\nThe log is at \(logPath).")
        }
    }

    func poll(attemptsLeft: Int) {
        if attemptsLeft <= 0 {
            note("gave up waiting for the server")
            alert("Hearth did not start", "The local server never answered. The log is at ~/Library/Logs/Hearth.log, which is likely more honest than I am.")
            return
        }
        checkHealth { [weak self] healthy in
            guard let self else { return }
            if healthy {
                note("server answered, loading")
                self.load()
            } else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                    self.poll(attemptsLeft: attemptsLeft - 1)
                }
            }
        }
    }

    func load() {
        guard let url = URL(string: baseURL) else { return }
        note("loading \(url.absoluteString)")
        webView.load(URLRequest(url: url))
    }

    func alert(_ title: String, _ message: String) {
        note("alert: \(title)")
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = message
        alert.alertStyle = .warning
        alert.addButton(withTitle: "Fine")
        alert.runModal()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        note("quit requested")
        if startedServer, let process = server, process.isRunning {
            process.terminate()
        }
        return .terminateNow
    }

    func applicationWillTerminate(_ notification: Notification) {
        note("terminating")
        if startedServer, let process = server, process.isRunning {
            process.terminate()
        }
    }

    // target="_blank" should be a real browser, not a mystery window.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            NSWorkspace.shared.open(url)
        }
        return nil
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        note("page loaded: \(webView.title ?? "untitled")")
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        note("page failed: \(error.localizedDescription)")
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        note("page failed early: \(error.localizedDescription)")
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = navigationAction.request.url,
           let host = url.host,
           host != "127.0.0.1" && host != "localhost" {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    private func buildMenu() {
        let mainMenu = NSMenu()

        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "About Hearth", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide Hearth", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(withTitle: "Quit Hearth", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        mainMenu.addItem(appItem)

        let editItem = NSMenuItem()
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        let redo = NSMenuItem(title: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
        redo.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(redo)
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = editMenu
        mainMenu.addItem(editItem)

        let viewItem = NSMenuItem()
        let viewMenu = NSMenu(title: "View")
        viewMenu.addItem(withTitle: "Reload", action: #selector(reloadPage), keyEquivalent: "r")
        let browser = NSMenuItem(title: "Open in Browser", action: #selector(openInBrowser), keyEquivalent: "O")
        browser.keyEquivalentModifierMask = [.command, .shift]
        viewMenu.addItem(browser)
        viewItem.submenu = viewMenu
        mainMenu.addItem(viewItem)

        NSApp.mainMenu = mainMenu
    }

    @objc func reloadPage() {
        webView?.reload()
    }

    @objc func openInBrowser() {
        if let url = URL(string: baseURL) {
            NSWorkspace.shared.open(url)
        }
    }
}

let application = NSApplication.shared
let delegate = AppDelegate()
application.delegate = delegate
application.setActivationPolicy(.regular)
application.run()
