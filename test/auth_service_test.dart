import 'package:flutter_test/flutter_test.dart';
import 'package:lingoflow/services/auth_service.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  test('isLoggedIn requires phone, userId, and non-empty token', () async {
    final auth = AuthService();

    expect(await auth.isLoggedIn(), isFalse);

    await auth.saveSession('+84912345678', 1);
    expect(await auth.isLoggedIn(), isFalse);

    await auth.saveSession('+84912345678', 1, token: '');
    expect(await auth.isLoggedIn(), isFalse);

    await auth.saveSession('+84912345678', 1, token: 'abc123');
    expect(await auth.isLoggedIn(), isTrue);

    final session = await auth.getSession();
    expect(session?['userId'], 1);
    expect(session?['token'], 'abc123');
  });
}
