import AppKit
import WebKit

// The Codex process is per window. Only its public stdio protocol crosses the
// bridge. The web view loads our bundled page and has no network access.
final class Client: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate, NSWindowDelegate {
    let input = Pipe()
    let output = Pipe()
    let process = Process()
    let writer = DispatchQueue(label: "org.codex-dsh.write")
    let reader = DispatchQueue(label: "org.codex-dsh.read")
    var window: NSWindow!
    var web: WKWebView!
    var quitting = false
    var busy = false
    var project: URL?
    var mainPageLoaded = false
    var connected = false
    let checking = CommandLine.arguments.contains("--check")
    var profile: URL {
        let env = ProcessInfo.processInfo.environment
        let root = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".codex")
        return URL(fileURLWithPath:env["CODEX_HOME"] ?? root.path).resolvingSymlinksInPath()
            .appendingPathComponent("codex-dsh.json")
    }
    let allowed = Set(["initialize", "initialized", "thread/list", "thread/turns/list", "thread/start",
                       "thread/resume", "turn/start", "turn/interrupt", "model/list",
                       "plugin/list", "account/usage/read", "thread/name/set", "config/read"])
    var executable: URL? {
        let fm = FileManager.default
        let candidates = [ProcessInfo.processInfo.environment["CODEX_CLI_PATH"],
          "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex",
          "/Applications/Codex.app/Contents/Resources/codex", "/opt/homebrew/bin/codex", "/usr/local/bin/codex"]
        return candidates.compactMap { $0 }.first(where: { fm.isExecutableFile(atPath: $0) }).map { URL(fileURLWithPath:$0) }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu = NSMenu()
        let appItem = menu.addItem(withTitle:"App", action:nil, keyEquivalent:"")
        let appMenu = NSMenu()
        appItem.submenu = appMenu
        appMenu.addItem(withTitle:"Hide Codex DSH", action:#selector(NSApplication.hide(_:)), keyEquivalent:"h")
        appMenu.addItem(withTitle:"Quit Codex DSH", action:#selector(NSApplication.terminate(_:)), keyEquivalent:"q")
        let edit = NSMenu(title:"Edit")
        let item = menu.addItem(withTitle:"Edit", action:nil, keyEquivalent:"")
        item.submenu = edit
        for (name, action, key) in [("Undo","undo:","z"),("Redo","redo:","Z"),("Cut","cut:","x"),
          ("Copy","copy:","c"),("Paste","paste:","v"),("Select All","selectAll:","a")] {
            edit.addItem(withTitle:name,action:NSSelectorFromString(action),keyEquivalent:key)
        }
        let win = NSMenu(title:"Window")
        menu.addItem(withTitle:"Window",action:nil,keyEquivalent:"").submenu = win
        win.addItem(withTitle:"Minimize",action:#selector(NSWindow.performMiniaturize(_:)),keyEquivalent:"m")
        win.addItem(withTitle:"Close",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        NSApp.mainMenu = menu
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.userContentController.add(self, name:"desktop")
        web = WKWebView(frame:.zero,configuration:config)
        web.navigationDelegate = self
        let size = NSScreen.main?.visibleFrame.size ?? NSSize(width:1280,height:840)
        window = NSWindow(contentRect:NSRect(x:0,y:0,width:min(1440,size.width*0.92),height:min(940,size.height*0.94)),
          styleMask:[.titled,.closable,.miniaturizable,.resizable,.fullSizeContentView],backing:.buffered,defer:false)
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.title = "Codex DSH"
        window.isMovableByWindowBackground = true
        window.minSize = NSSize(width:620,height:500)
        window.contentView = web
        window.delegate = self
        window.center()
        window.setFrameAutosaveName("Codex DSH")
        if !checking {
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps:true)
        }
        do {
            guard let entry = Bundle.main.url(forResource:"desktop",withExtension:"html") else {
                throw CocoaError(.fileNoSuchFile)
            }
            web.loadHTMLString(try String(contentsOf:entry,encoding:.utf8),baseURL:nil)
        } catch { alert(error.localizedDescription) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if !mainPageLoaded && navigationAction.request.url?.absoluteString == "about:blank" {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
        }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { mainPageLoaded = true }

    func alert(_ text: String) {
        let box = NSAlert()
        box.messageText = "Codex DSH"
        box.informativeText = text
        box.runModal()
    }

    func connect() {
        guard let bin = executable else {
            emit(["event":"disconnected","message":"Install the Codex app or Codex CLI first."])
            return
        }
        let fm = FileManager.default
        var env = ProcessInfo.processInfo.environment
        env["CODEX_HOME"] = profile.deletingLastPathComponent().path
        env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:" + (env["PATH"] ?? "/usr/bin:/bin:/usr/sbin:/sbin")
        var prefs = [String:Any]()
        if fm.fileExists(atPath:profile.path) {
            do {
                let data = try Data(contentsOf:profile)
                guard let saved = try JSONSerialization.jsonObject(with:data) as? [String:Any] else {
                    throw CocoaError(.fileReadCorruptFile)
                }
                prefs = saved
            } catch {
                emit(["event":"disconnected","message":"Cannot load codex-dsh.json. " + error.localizedDescription])
                return
            }
        }
        let base = URL(fileURLWithPath:prefs["cwd"] as? String ?? fm.homeDirectoryForCurrentUser.path,isDirectory:true)
        let start = fm.fileExists(atPath:base.path) ? base : fm.homeDirectoryForCurrentUser
        project = start
        process.executableURL = bin
        process.arguments = ["app-server","--listen","stdio://"]
        process.environment = env
        process.currentDirectoryURL = start
        process.standardInput = input
        process.standardOutput = output
        process.standardError = FileHandle.nullDevice
        process.terminationHandler = { [weak self] p in
            DispatchQueue.main.async {
                guard let self, !self.quitting else { return }
                self.emit(["event":"disconnected","message":"Codex stopped (exit \(p.terminationStatus)). Reopen Codex DSH to reconnect."])
            }
        }
        do { try process.run() }
        catch { emit(["event":"disconnected","message":error.localizedDescription]); return }
        emit(["event":"ready","cwd":start.path, "username":NSFullUserName(), "local":prefs, "checking":checking])
        reader.async { [weak self] in self?.readLoop() }
    }
    func readLoop() {
        let file = output.fileHandleForReading
        var buffer = Data()
        while true {
            let chunk = file.availableData
            if chunk.isEmpty { return }
            buffer.append(chunk)
            while let nl = buffer.firstIndex(of:10) {
                let line = buffer.prefix(upTo:nl)
                buffer.removeSubrange(...nl)
                guard var obj = (try? JSONSerialization.jsonObject(with:line)) as? [String:Any] else { continue }
                // Keep credentials and the rest of config.toml in the native process.
                if var reply = obj["result"] as? [String:Any], let cfg = reply["config"] as? [String:Any] {
                    reply = ["config":cfg.filter { ["model","model_reasoning_effort"].contains($0.key) }]
                    obj["result"] = reply
                }
                if obj["method"] as? String == "account/chatgptAuthTokens/refresh" {
                    if let id = obj["id"] { send(["id":id,"error":["code":-32601,"message":"Sign in using Codex."]]) }
                    continue
                }
                let msg = obj
                DispatchQueue.main.async { [weak self] in self?.emit(msg) }
            }
        }
    }
    func send(_ value: [String:Any]) {
        writer.async { [weak self] in
            guard let self, self.process.isRunning else { return }
            do {
                var line = try JSONSerialization.data(withJSONObject:value)
                line.append(10)
                try self.input.fileHandleForWriting.write(contentsOf:line)
            } catch {
                DispatchQueue.main.async { self.emit(["event":"disconnected","message":error.localizedDescription]) }
            }
        }
    }
    func emit(_ value: [String:Any]) {
        guard !quitting else { return }
        web.callAsyncJavaScript("window.receive(message)",arguments:["message":value],in:nil,in:.page) { result in
            if case .failure(let error) = result { NSLog("Codex DSH: %@",error.localizedDescription) }
        }
    }
    func userContentController(_ userContentController: WKUserContentController,didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let obj = message.body as? [String:Any], let action=obj["action"] as? String else { return }
        switch action {
        case "connect":
            if !connected { connected = true; connect() }
        case "report":
            if checking, let report = obj["report"] as? [String:Any],
               let data = try? JSONSerialization.data(withJSONObject:report) {
                FileHandle.standardOutput.write(data)
                FileHandle.standardOutput.write(Data([10]))
                NSApp.terminate(nil)
            }
        case "rpc":
            guard let msg=obj["msg"] as? [String:Any] else { return }
            if let method=msg["method"] as? String {
                guard allowed.contains(method) else { return }
                if checking && ["turn/start","turn/interrupt","thread/name/set","thread/start","thread/resume"].contains(method) { return }
            } else if msg["id"]==nil { return }
            send(msg)
        case "busy": busy = obj["value"] as? Bool ?? false
        case "keep":
            if !checking, let data=obj["data"] as? [String:Any] {
                do {
                    let bytes = try JSONSerialization.data(withJSONObject:data,options:[.prettyPrinted,.sortedKeys])
                    try bytes.write(to:profile,options:.atomic)
                } catch { alert(error.localizedDescription) }
            }
        case "copy":
            if let text=obj["text"] as? String {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(text,forType:.string)
            }
        case "link":
            if let text=obj["url"] as? String, let url=URL(string:text), ["https","http"].contains(url.scheme ?? "") { NSWorkspace.shared.open(url) }
        case "selectFolder","attach":
            let folders = action == "selectFolder"
            let dialog = NSOpenPanel()
            dialog.canChooseFiles = !folders
            dialog.canChooseDirectories = folders
            dialog.allowsMultipleSelection = !folders
            dialog.directoryURL = project
            dialog.beginSheetModal(for:window) { [weak self] result in
                guard result == .OK else { return }
                self?.emit(["event":action, "paths":dialog.urls.map(\.path)])
            }
        default:break
        }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication) -> Bool { true }
    func applicationShouldTerminate(_ sender:NSApplication) -> NSApplication.TerminateReply {
        if busy {
            let box=NSAlert()
            box.messageText="A Codex turn is running."
            box.informativeText="Quitting will interrupt it."
            box.addButton(withTitle:"Keep working")
            box.addButton(withTitle:"Quit")
            if box.runModal() == .alertFirstButtonReturn { return .terminateCancel }
        }
        return .terminateNow
    }
    func windowShouldClose(_ sender:NSWindow) -> Bool {
        if busy { NSApp.terminate(nil); return false }
        return true
    }
    func applicationWillTerminate(_ notification:Notification) {
        quitting=true
        if process.isRunning {
            try? input.fileHandleForWriting.close()
            process.terminate()
        }
    }
}
let app=NSApplication.shared
let delegate=Client()
app.delegate=delegate
app.setActivationPolicy(delegate.checking ? .accessory : .regular)
app.run()
