import 'package:flutter_test/flutter_test.dart';
import 'package:yes/main.dart';

void main() {
  testWidgets('App launches with scanner screen', (WidgetTester tester) async {
    await tester.pumpWidget(const ClaudeRemoteApp());
    expect(find.text('Claude Remote'), findsOneWidget);
    expect(find.text('手动输入地址'), findsOneWidget);
  });
}
