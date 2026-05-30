import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import '../app_language.dart';

class RemoteFile {
  final String name;
  final String type;
  final int size;
  final DateTime modifiedAt;
  final String extension;
  final bool hidden;

  const RemoteFile({
    required this.name,
    required this.type,
    required this.size,
    required this.modifiedAt,
    required this.extension,
    required this.hidden,
  });

  bool get isDirectory => type == 'directory';

  factory RemoteFile.fromJson(Map<String, dynamic> json) {
    return RemoteFile(
      name: json['name'] as String? ?? '',
      type: json['type'] as String? ?? 'other',
      size: json['size'] as int? ?? 0,
      modifiedAt: DateTime.tryParse(json['modifiedAt'] as String? ?? '') ??
          DateTime.fromMillisecondsSinceEpoch(0),
      extension: json['extension'] as String? ?? '',
      hidden: json['hidden'] as bool? ?? false,
    );
  }
}

class FilesScreen extends StatefulWidget {
  final String baseUrl;
  const FilesScreen({super.key, required this.baseUrl});

  @override
  State<FilesScreen> createState() => _FilesScreenState();
}

class _FilesScreenState extends State<FilesScreen> {
  bool _isLoading = true;
  String? _error;
  String _cwd = '';
  List<RemoteFile> _files = const [];
  String _filter = 'all';

  @override
  void initState() {
    super.initState();
    _loadFiles();
  }

  Uri get _filesUri {
    final uri = Uri.parse(widget.baseUrl);
    return uri.replace(path: '/api/files', query: '');
  }

  List<RemoteFile> get _visibleFiles {
    if (_filter == 'dirs') return _files.where((file) => file.isDirectory).toList();
    if (_filter == 'files') return _files.where((file) => !file.isDirectory).toList();
    return _files;
  }

  Future<void> _loadFiles() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });

    try {
      final response = await http.get(_filesUri).timeout(const Duration(seconds: 8));
      if (response.statusCode != 200) {
        throw Exception('HTTP ${response.statusCode}');
      }

      final data = jsonDecode(response.body) as Map<String, dynamic>;
      final files = (data['files'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(RemoteFile.fromJson)
          .toList();

      if (!mounted) return;
      setState(() {
        _cwd = data['cwd'] as String? ?? '';
        _files = files;
        _isLoading = false;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _error = err.toString();
      });
    }
  }

  String _formatSize(BuildContext context, RemoteFile file) {
    if (file.isDirectory) return tr(context).folder;
    final units = ['B', 'KB', 'MB', 'GB'];
    var size = file.size.toDouble();
    var unit = 0;
    while (size >= 1024 && unit < units.length - 1) {
      size /= 1024;
      unit++;
    }
    return unit == 0 ? '${size.toInt()} ${units[unit]}' : '${size.toStringAsFixed(1)} ${units[unit]}';
  }

  String _formatModified(DateTime value) {
    if (value.millisecondsSinceEpoch == 0) return '-';
    String two(int number) => number.toString().padLeft(2, '0');
    return '${value.year}-${two(value.month)}-${two(value.day)} ${two(value.hour)}:${two(value.minute)}';
  }

  IconData _iconFor(RemoteFile file) {
    if (file.isDirectory) return Icons.folder;
    switch (file.extension.toLowerCase()) {
      case 'dart':
      case 'js':
      case 'ts':
      case 'json':
      case 'html':
      case 'css':
        return Icons.code;
      case 'png':
      case 'jpg':
      case 'jpeg':
      case 'webp':
        return Icons.image_outlined;
      case 'md':
      case 'txt':
        return Icons.article_outlined;
      default:
        return Icons.insert_drive_file_outlined;
    }
  }

  Widget _buildFilter(String value, String label, IconData icon) {
    final selected = _filter == value;
    return ChoiceChip(
      selected: selected,
      avatar: Icon(icon, size: 16),
      label: Text(label),
      onSelected: (_) => setState(() => _filter = value),
      selectedColor: const Color(0xFF1F4D3A),
      backgroundColor: const Color(0xFF171B24),
      labelStyle: TextStyle(
        color: selected ? Colors.white : const Color(0xFFB7BECC),
      ),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final text = tr(context);
    final visibleFiles = _visibleFiles;
    final directoryCount = _files.where((file) => file.isDirectory).length;
    final fileCount = _files.length - directoryCount;

    return RefreshIndicator(
      onRefresh: _loadFiles,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 24),
        children: [
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: const Color(0xFF151A22),
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: const Color(0xFF273042)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(Icons.storage, size: 18, color: Colors.greenAccent),
                    const SizedBox(width: 8),
                    Text(
                      text.currentDirectory,
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    const Spacer(),
                    IconButton(
                      tooltip: text.refresh,
                      onPressed: _loadFiles,
                      icon: const Icon(Icons.refresh),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  _cwd.isEmpty ? widget.baseUrl : _cwd,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: Color(0xFF9AA3B5), fontSize: 13),
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    _buildFilter('all', '${text.all} ${_files.length}', Icons.list),
                    _buildFilter('dirs', '${text.folders} $directoryCount', Icons.folder_outlined),
                    _buildFilter('files', '${text.file} $fileCount', Icons.description_outlined),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          if (_isLoading)
            const Padding(
              padding: EdgeInsets.only(top: 64),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (_error != null)
            _ErrorState(message: _error!, onRetry: _loadFiles)
          else if (visibleFiles.isEmpty)
            const _EmptyState()
          else
            ...visibleFiles.map(
              (file) => _FileRow(
                file: file,
                icon: _iconFor(file),
                sizeLabel: _formatSize(context, file),
                modifiedLabel: _formatModified(file.modifiedAt),
              ),
            ),
        ],
      ),
    );
  }
}

class _FileRow extends StatelessWidget {
  final RemoteFile file;
  final IconData icon;
  final String sizeLabel;
  final String modifiedLabel;

  const _FileRow({
    required this.file,
    required this.icon,
    required this.sizeLabel,
    required this.modifiedLabel,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
      decoration: BoxDecoration(
        color: const Color(0xFF121720),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: const Color(0xFF232B3A)),
      ),
      child: Row(
        children: [
          Icon(
            icon,
            color: file.isDirectory ? const Color(0xFFFFC857) : const Color(0xFF7CB7FF),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        file.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                      ),
                    ),
                    if (file.hidden)
                      const Padding(
                        padding: EdgeInsets.only(left: 6),
                        child: Icon(Icons.visibility_off_outlined, size: 15, color: Color(0xFF7E8798)),
                      ),
                  ],
                ),
                const SizedBox(height: 5),
                Text(
                  '$sizeLabel · $modifiedLabel',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: Color(0xFF8F98AA), fontSize: 12),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ErrorState extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;

  const _ErrorState({required this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    final text = tr(context);
    return Padding(
      padding: const EdgeInsets.only(top: 56),
      child: Column(
        children: [
          const Icon(Icons.cloud_off, color: Colors.redAccent, size: 44),
          const SizedBox(height: 12),
          Text(text.fileLoadFailed),
          const SizedBox(height: 6),
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(color: Color(0xFF8F98AA), fontSize: 12),
          ),
          const SizedBox(height: 16),
          OutlinedButton.icon(
            onPressed: onRetry,
            icon: const Icon(Icons.refresh),
            label: Text(text.retry),
          ),
        ],
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 72),
      child: Column(
        children: [
          const Icon(Icons.folder_off_outlined, color: Color(0xFF8F98AA), size: 44),
          const SizedBox(height: 12),
          Text(tr(context).emptyDirectory),
        ],
      ),
    );
  }
}
