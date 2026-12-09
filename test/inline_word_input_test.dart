import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lingoflow/widgets/inline_word_input.dart';

void main() {
  group('hintPrefixFor', () {
    test('chưa gợi ý thì không có tiền tố', () {
      expect(hintPrefixFor('hello', 0), '');
    });

    test('gợi ý 1 lần lộ 2 ký tự đầu', () {
      expect(hintPrefixFor('hello', 1), 'he');
      expect(hintPrefixFor('hello', 2), 'hel');
    });

    test('không vượt quá độ dài từ', () {
      expect(hintPrefixFor('hi', 10), 'hi');
    });
  });

  group('applyHintPrefix', () {
    TextEditingValue value(String text) => TextEditingValue(
      text: text,
      selection: TextSelection.collapsed(offset: text.length),
    );

    test('bỏ đúng số ký tự vừa lộ để gõ tiếp sau tiền tố', () {
      final next = applyHintPrefix(
        word: 'hello',
        oldHintLevel: 0,
        newHintLevel: 1,
        value: value('hello'),
      );
      expect(next.text, 'llo');
      expect(
        typingAttempt(word: 'hello', hintLevel: 1, input: next.text),
        'hello',
      );
    });

    test('tăng gợi ý tiếp chỉ cắt thêm 1 ký tự', () {
      final next = applyHintPrefix(
        word: 'hello',
        oldHintLevel: 1,
        newHintLevel: 2,
        value: value('llo'),
      );
      expect(next.text, 'lo');
      expect(
        typingAttempt(word: 'hello', hintLevel: 2, input: next.text),
        'hello',
      );
    });

    test('gõ ít hơn tiền tố thì ô nhập rỗng, vẫn ghép đủ tiền tố', () {
      final next = applyHintPrefix(
        word: 'hello',
        oldHintLevel: 0,
        newHintLevel: 1,
        value: value('h'),
      );
      expect(next.text, '');
      expect(
        typingAttempt(word: 'hello', hintLevel: 1, input: next.text),
        'he',
      );
    });
  });

  group('isTypingAnswerCorrect', () {
    test('gõ tiếp sau gợi ý đúng thì đúng', () {
      expect(
        isTypingAnswerCorrect(word: 'hello', hintLevel: 2, input: 'lo'),
        isTrue,
      );
    });

    test('không phân biệt hoa thường và khoảng trắng thừa', () {
      expect(
        isTypingAnswerCorrect(word: 'Hello', hintLevel: 0, input: '  hello '),
        isTrue,
      );
    });

    test('thiếu ký tự thì sai', () {
      expect(
        isTypingAnswerCorrect(word: 'hello', hintLevel: 1, input: 'lo'),
        isFalse,
      );
    });
  });
}
