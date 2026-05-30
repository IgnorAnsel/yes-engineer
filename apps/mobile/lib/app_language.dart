import 'package:flutter/material.dart';

enum AppLanguage {
  zh,
  en,
}

class AppLanguageController extends ValueNotifier<AppLanguage> {
  AppLanguageController() : super(AppLanguage.zh);

  void setLanguage(AppLanguage nextLanguage) {
    value = nextLanguage;
  }
}

final appLanguage = AppLanguageController();

class AppText {
  final AppLanguage currentLanguage;
  const AppText(this.currentLanguage);

  bool get isZh => currentLanguage == AppLanguage.zh;

  String get appName => 'Claude Remote';
  String get scanSubtitle => isZh
      ? '\u626b\u63cf\u7535\u8111\u7aef\u4e8c\u7ef4\u7801\u8fde\u63a5\u7ec8\u7aef\u4e0e\u6587\u4ef6\u5217\u8868'
      : 'Scan the desktop QR code to connect terminal and files';
  String get manualInput => isZh ? '\u624b\u52a8\u8f93\u5165\u5730\u5740' : 'Enter address';
  String get manualConnect => isZh ? '\u624b\u52a8\u8fde\u63a5' : 'Connect manually';
  String get cancel => isZh ? '\u53d6\u6d88' : 'Cancel';
  String get connect => isZh ? '\u8fde\u63a5' : 'Connect';
  String get reconnect => isZh ? '\u91cd\u65b0\u8fde\u63a5' : 'Reconnect';
  String get terminal => isZh ? '\u7ec8\u7aef' : 'Terminal';
  String get files => isZh ? '\u6587\u4ef6' : 'Files';
  String get settings => isZh ? '\u8bbe\u7f6e' : 'Settings';
  String get languageLabel => isZh ? '\u8bed\u8a00' : 'Language';
  String get chinese => isZh ? '\u4e2d\u6587' : 'Chinese';
  String get english => isZh ? '\u82f1\u6587' : 'English';
  String get cameraPermissionDenied => isZh ? '\u76f8\u673a\u6743\u9650\u88ab\u62d2\u7edd' : 'Camera permission denied';
  String get currentDirectory => isZh ? '\u5f53\u524d\u76ee\u5f55' : 'Current directory';
  String get refresh => isZh ? '\u5237\u65b0' : 'Refresh';
  String get all => isZh ? '\u5168\u90e8' : 'All';
  String get folders => isZh ? '\u6587\u4ef6\u5939' : 'Folders';
  String get folder => isZh ? '\u6587\u4ef6\u5939' : 'Folder';
  String get file => isZh ? '\u6587\u4ef6' : 'Files';
  String get fileLoadFailed => isZh ? '\u6587\u4ef6\u5217\u8868\u52a0\u8f7d\u5931\u8d25' : 'Failed to load files';
  String get retry => isZh ? '\u91cd\u8bd5' : 'Retry';
  String get emptyDirectory => isZh ? '\u5f53\u524d\u76ee\u5f55\u4e3a\u7a7a' : 'This directory is empty';
}

AppText tr(BuildContext context) => AppText(appLanguage.value);
