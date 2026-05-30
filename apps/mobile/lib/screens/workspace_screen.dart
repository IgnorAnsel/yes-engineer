import 'package:flutter/material.dart';
import '../app_language.dart';
import '../main.dart';
import 'files_screen.dart';
import 'scanner_screen.dart';
import 'terminal_screen.dart';

class WorkspaceScreen extends StatefulWidget {
  final String url;
  const WorkspaceScreen({super.key, required this.url});

  @override
  State<WorkspaceScreen> createState() => _WorkspaceScreenState();
}

class _WorkspaceScreenState extends State<WorkspaceScreen> {
  int _index = 0;

  String get _hostLabel {
    final uri = Uri.tryParse(widget.url);
    return uri?.host.isNotEmpty == true ? uri!.host : widget.url;
  }

  void _disconnect() {
    Navigator.pushReplacement(
      context,
      MaterialPageRoute(builder: (_) => const ScannerScreen()),
    );
  }

  @override
  Widget build(BuildContext context) {
    final text = tr(context);
    final pages = [
      TerminalScreen(url: widget.url),
      FilesScreen(baseUrl: widget.url),
    ];

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _disconnect();
      },
      child: Scaffold(
        backgroundColor: const Color(0xFF0D0F14),
        appBar: AppBar(
          backgroundColor: const Color(0xFF11141B),
          elevation: 0,
          titleSpacing: 0,
          leading: IconButton(
            tooltip: text.reconnect,
            onPressed: _disconnect,
            icon: const Icon(Icons.qr_code_scanner),
          ),
          title: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                text.appName,
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
              ),
              Text(
                _hostLabel,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 12, color: Color(0xFF8A93A5)),
              ),
            ],
          ),
          actions: const [LanguageButton()],
        ),
        body: IndexedStack(index: _index, children: pages),
        bottomNavigationBar: NavigationBar(
          selectedIndex: _index,
          backgroundColor: const Color(0xFF11141B),
          indicatorColor: const Color(0xFF1F4D3A),
          onDestinationSelected: (value) => setState(() => _index = value),
          destinations: [
            NavigationDestination(
              icon: const Icon(Icons.terminal),
              selectedIcon: const Icon(Icons.terminal),
              label: text.terminal,
            ),
            NavigationDestination(
              icon: const Icon(Icons.folder_outlined),
              selectedIcon: const Icon(Icons.folder),
              label: text.files,
            ),
          ],
        ),
      ),
    );
  }
}
