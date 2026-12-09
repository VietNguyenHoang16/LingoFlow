import 'package:flutter/material.dart';

/// Tiền tố đã được gợi ý (tính cả ký tự đầu luôn hiện).
///
/// `hintLevel` = số ký tự đã bấm gợi ý; 0 nghĩa là chưa gợi ý.
String hintPrefixFor(String word, int hintLevel) {
  if (hintLevel <= 0) return '';
  final end = (hintLevel + 1).clamp(0, word.length);
  return word.substring(0, end);
}

/// Chuỗi người dùng đã nhập: tiền tố gợi ý + phần gõ thêm.
String typingAttempt({
  required String word,
  required int hintLevel,
  required String input,
}) => hintPrefixFor(word, hintLevel) + input;

/// So khớp câu trả lời (giữ nguyên quy tắc cũ: trim + lowercase).
bool isTypingAnswerCorrect({
  required String word,
  required int hintLevel,
  required String input,
}) =>
    typingAttempt(
      word: word,
      hintLevel: hintLevel,
      input: input,
    ).trim().toLowerCase() ==
    word.trim().toLowerCase();

/// Khi tăng gợi ý, phần tiền tố mới bị "khoá" nên bỏ đúng số ký tự vừa lộ
/// khỏi ô nhập để người dùng gõ tiếp ngay sau tiền tố.
TextEditingValue applyHintPrefix({
  required String word,
  required int oldHintLevel,
  required int newHintLevel,
  required TextEditingValue value,
}) {
  final drop =
      hintPrefixFor(word, newHintLevel).length -
      hintPrefixFor(word, oldHintLevel).length;
  if (drop <= 0) return value;
  final text = value.text;
  final cut = drop > text.length ? text.length : drop;
  final next = text.substring(cut);
  return TextEditingValue(
    text: next,
    selection: TextSelection.collapsed(offset: next.length),
    composing: TextRange.empty,
  );
}

/// Ô gõ từ kiểu "gõ ngay vào khung đáp án": mỗi ký tự là một ô, ký tự đã gõ
/// hiện ngay trong ô, gợi ý hiện mờ trong ô tiếp theo.
///
/// Một TextField trong suốt nằm dưới các ô để nhận bàn phím; phần hiển thị do
/// các ô vẽ, nên bàn phím/IME vẫn hoạt động như một ô nhập bình thường.
class InlineWordInput extends StatelessWidget {
  const InlineWordInput({
    super.key,
    required this.word,
    required this.hintLevel,
    required this.controller,
    required this.focusNode,
    this.fieldKey,
    this.compact = false,
    this.onSubmitted,
    this.onTap,
  });

  final String word;
  final int hintLevel;
  final TextEditingController controller;
  final FocusNode focusNode;
  final GlobalKey? fieldKey;
  final bool compact;
  final ValueChanged<String>? onSubmitted;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final prefix = hintPrefixFor(word, hintLevel);

    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 10 : 14,
        vertical: compact ? 12 : 16,
      ),
      decoration: BoxDecoration(
        color: theme.colorScheme.surfaceContainerLow,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: theme.colorScheme.outlineVariant),
      ),
      child: Stack(
        alignment: Alignment.center,
        children: [
          Positioned.fill(
            child: Opacity(
              opacity: 0,
              child: TextField(
                key: fieldKey,
                controller: controller,
                focusNode: focusNode,
                autofocus: false,
                showCursor: false,
                cursorColor: Colors.transparent,
                enableInteractiveSelection: false,
                autocorrect: false,
                enableSuggestions: false,
                textCapitalization: TextCapitalization.none,
                keyboardType: TextInputType.text,
                textInputAction: TextInputAction.done,
                textAlign: TextAlign.center,
                style: const TextStyle(color: Colors.transparent),
                decoration: const InputDecoration(
                  isCollapsed: true,
                  border: InputBorder.none,
                  contentPadding: EdgeInsets.zero,
                ),
                onTap: onTap,
                onSubmitted: onSubmitted,
              ),
            ),
          ),
          IgnorePointer(
            child: ValueListenableBuilder<TextEditingValue>(
              valueListenable: controller,
              builder: (context, value, _) {
                final typed = (prefix + value.text);
                return _buildSlots(context, typed);
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSlots(BuildContext context, String typed) {
    final theme = Theme.of(context);
    final slotWidth = compact ? 30.0 : 36.0;
    final slotHeight = compact ? 40.0 : 48.0;
    final children = <Widget>[];

    // Gợi ý mờ: ký tự đầu và ký tự cuối luôn hiện làm manh mối.
    final ghostIndexes = <int>{
      if (word.isNotEmpty) 0,
      if (word.length > 1) word.length - 1,
    };

    // Ô kế tiếp cần gõ (bỏ qua khoảng trắng để vẫn có điểm nhấn).
    var activeIndex = typed.length;
    while (activeIndex < word.length && word[activeIndex] == ' ') {
      activeIndex++;
    }

    for (var i = 0; i < word.length; i++) {
      final ch = word[i];
      if (ch == ' ') {
        if (children.isNotEmpty) {
          children.add(SizedBox(width: compact ? 12 : 16));
        }
        continue;
      }

      final typedChar = i < typed.length ? typed[i] : null;
      final isGhost = typedChar == null && ghostIndexes.contains(i);
      final isActive = typedChar == null && i == activeIndex;

      children.add(
        AnimatedContainer(
          duration: const Duration(milliseconds: 140),
          curve: Curves.easeOut,
          width: slotWidth,
          height: slotHeight,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: typedChar != null
                ? theme.colorScheme.primary.withAlpha(24)
                : theme.colorScheme.surfaceContainerHighest.withAlpha(140),
            borderRadius: BorderRadius.circular(compact ? 10 : 12),
            border: Border.all(
              color: isActive
                  ? theme.colorScheme.primary
                  : typedChar != null
                  ? theme.colorScheme.primary.withAlpha(110)
                  : theme.colorScheme.outlineVariant.withAlpha(180),
              width: isActive ? 2 : 1.2,
            ),
            boxShadow: isActive
                ? [
                    BoxShadow(
                      color: theme.colorScheme.primary.withAlpha(45),
                      blurRadius: 10,
                      offset: const Offset(0, 3),
                    ),
                  ]
                : null,
          ),
          child: Text(
            typedChar ?? (isGhost ? ch : ''),
            style: TextStyle(
              fontFamily: 'Plus Jakarta Sans',
              fontSize: compact ? 18 : 22,
              fontWeight: FontWeight.w800,
              color: typedChar != null
                  ? theme.colorScheme.onSurface
                  : theme.colorScheme.primary.withAlpha(95),
            ),
          ),
        ),
      );
    }

    return Wrap(
      alignment: WrapAlignment.center,
      spacing: compact ? 4 : 6,
      runSpacing: 8,
      children: children,
    );
  }
}
