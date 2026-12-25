import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lingoflow/pages/intro_page.dart';
import 'package:lingoflow/pages/login_page.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  testWidgets('tap intro before 2.2s skips immediately to LoginPage', (tester) async {
    SharedPreferences.setMockInitialValues({});

    await tester.pumpWidget(const MaterialApp(home: IntroPage()));
    await tester.pump();
    await tester.tap(find.byType(IntroPage));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    expect(find.byType(LoginPage), findsOneWidget);
  });

  testWidgets('session without token navigates to LoginPage', (tester) async {
    SharedPreferences.setMockInitialValues({
      'logged_in_phone': '+84375098325',
      'logged_in_user_id': 1,
    });

    await tester.pumpWidget(const MaterialApp(home: IntroPage()));
    await tester.pump();
    await tester.tap(find.byType(IntroPage));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    expect(find.byType(LoginPage), findsOneWidget);
  });
}
