import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:qr_code_scanner_plus/qr_code_scanner_plus.dart';
import '../app_language.dart';
import '../main.dart';
import 'workspace_screen.dart';

class ScannerScreen extends StatefulWidget {
  const ScannerScreen({super.key});

  @override
  State<ScannerScreen> createState() => _ScannerScreenState();
}

class _ScannerScreenState extends State<ScannerScreen> {
  final GlobalKey _qrKey = GlobalKey(debugLabel: 'QR');
  QRViewController? _controller;
  bool _hasScanned = false;

  @override
  void reassemble() {
    super.reassemble();
    if (Platform.isAndroid) {
      _controller?.pauseCamera();
    }
    _controller?.resumeCamera();
  }

  void _connect(String rawUrl) {
    final url = rawUrl.trim();
    if (url.isEmpty) return;
    if (!url.startsWith('http://') && !url.startsWith('https://')) return;

    Navigator.pushReplacement(
      context,
      MaterialPageRoute(builder: (_) => WorkspaceScreen(url: url)),
    );
  }

  void _onQrViewCreated(QRViewController controller) {
    _controller = controller;
    controller.scannedDataStream.listen((scanData) {
      if (_hasScanned) return;
      final code = scanData.code;
      if (code == null || code.isEmpty) return;
      if (!code.startsWith('http://') && !code.startsWith('https://')) return;

      _hasScanned = true;
      HapticFeedback.heavyImpact();
      controller.pauseCamera();
      _connect(code);
    });
  }

  void _showManualInput() {
    final text = tr(context);
    final controller = TextEditingController();
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(text.manualInput),
        content: TextField(
          controller: controller,
          decoration: const InputDecoration(
            hintText: 'http://192.168.x.x:3721',
            border: OutlineInputBorder(),
          ),
          keyboardType: TextInputType.url,
          autofocus: true,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(text.cancel),
          ),
          FilledButton(
            onPressed: () {
              Navigator.pop(ctx);
              _connect(controller.text);
            },
            child: Text(text.connect),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final text = tr(context);

    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(
        fit: StackFit.expand,
        children: [
          QRView(
            key: _qrKey,
            onQRViewCreated: _onQrViewCreated,
            overlay: QrScannerOverlayShape(
              borderColor: Colors.greenAccent,
              borderRadius: 16,
              borderLength: 32,
              borderWidth: 8,
              cutOutSize: 250,
            ),
            onPermissionSet: (controller, isGranted) {
              if (!isGranted && mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text(text.cameraPermissionDenied)),
                );
              }
            },
          ),
          Positioned.fill(
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      Colors.black.withAlpha(150),
                      Colors.transparent,
                      Colors.black.withAlpha(190),
                    ],
                  ),
                ),
              ),
            ),
          ),
          Positioned(
            top: 40,
            right: 12,
            child: SafeArea(child: const LanguageButton()),
          ),
          Positioned(
            top: 76,
            left: 24,
            right: 24,
            child: IgnorePointer(
              child: Column(
                children: [
                  Text(
                    text.appName,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 24,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    text.scanSubtitle,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: Colors.white.withAlpha(190),
                      fontSize: 14,
                    ),
                  ),
                ],
              ),
            ),
          ),
          Positioned(
            bottom: 48,
            left: 32,
            right: 32,
            child: OutlinedButton.icon(
              onPressed: _showManualInput,
              icon: const Icon(Icons.edit),
              label: Text(text.manualInput),
              style: OutlinedButton.styleFrom(
                foregroundColor: Colors.white,
                side: const BorderSide(color: Colors.white30),
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(8),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
