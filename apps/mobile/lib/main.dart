import 'package:flutter/material.dart';
import 'app_language.dart';
import 'screens/scanner_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ClaudeRemoteApp());
}

class ClaudeRemoteApp extends StatelessWidget {
  const ClaudeRemoteApp({super.key});

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<AppLanguage>(
      valueListenable: appLanguage,
      builder: (context, language, _) {
        return MaterialApp(
          title: 'Claude Remote',
          debugShowCheckedModeBanner: false,
          theme: ThemeData.dark().copyWith(
            colorScheme: ColorScheme.fromSeed(
              seedColor: Colors.greenAccent,
              brightness: Brightness.dark,
            ),
          ),
          home: const ScannerScreen(),
        );
      },
    );
  }
}

class LanguageButton extends StatelessWidget {
  const LanguageButton({super.key});

  void _showLanguageSheet(BuildContext context) {
    final text = tr(context);
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: const Color(0xFF151A22),
      showDragHandle: true,
      builder: (context) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  text.languageLabel,
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 12),
                _LanguageTile(
                  language: AppLanguage.zh,
                  label: text.chinese,
                ),
                _LanguageTile(
                  language: AppLanguage.en,
                  label: text.english,
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: tr(context).settings,
      onPressed: () => _showLanguageSheet(context),
      icon: const Icon(Icons.settings),
    );
  }
}

class _LanguageTile extends StatelessWidget {
  final AppLanguage language;
  final String label;

  const _LanguageTile({
    required this.language,
    required this.label,
  });

  @override
  Widget build(BuildContext context) {
    final selected = appLanguage.value == language;
    return ListTile(
      leading: Icon(
        selected ? Icons.radio_button_checked : Icons.radio_button_unchecked,
      ),
      title: Text(label),
      onTap: () {
        appLanguage.setLanguage(language);
        Navigator.pop(context);
      },
    );
  }
}
