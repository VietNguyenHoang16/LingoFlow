import 'package:flutter/material.dart';

import 'synonym_block.dart';
import 'example_pairs.dart';

/// Panel ví dụ kiểu mặt sau flashcard cho màn Review.
/// Nền sáng, chữ tối — đặt dưới thẻ đáp án gradient sau khi người dùng
/// nhập từ (hoặc bấm Show answer ở chế độ grammar).
/// Trả [SizedBox.shrink] khi [example] rỗng.
class ReviewExamplePanel extends StatelessWidget {
  final String word;
  final String example;
  final String? translation;
  final String? target;
  final String commonSynonyms;
  final Color accent;
  final bool compact;
  final VoidCallback onSpeak;

  const ReviewExamplePanel({
    super.key,
    required this.word,
    required this.example,
    this.translation,
    this.target,
    this.commonSynonyms = '',
    required this.accent,
    this.compact = false,
    required this.onSpeak,
  });

  @override
  Widget build(BuildContext context) {
    if (example.isEmpty && commonSynonyms.trim().isEmpty) {
      return const SizedBox.shrink();
    }
    final theme = Theme.of(context);
    return Container(
      width: double.infinity,
      margin: EdgeInsets.fromLTRB(20, compact ? 8 : 12, 20, 0),
      padding: EdgeInsets.all(compact ? 14 : 20),
      decoration: BoxDecoration(
        color: theme.colorScheme.surfaceContainerLowest,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: accent.withAlpha(60)),
        boxShadow: [
          BoxShadow(
            color: accent.withAlpha(25),
            blurRadius: 12,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  word,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: 'Plus Jakarta Sans',
                    fontSize: compact ? 18 : 20,
                    fontWeight: FontWeight.w700,
                    color: accent,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: accent.withAlpha(25),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Text(
                  'Định nghĩa & Ví dụ',
                  style: TextStyle(
                    fontFamily: 'Be Vietnam Pro',
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: accent,
                  ),
                ),
              ),
            ],
          ),
          if (example.isNotEmpty) ...[
            SizedBox(height: compact ? 8 : 10),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: theme.colorScheme.surfaceContainerLow,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.format_quote_rounded,
                        size: 14,
                        color: accent.withAlpha(150),
                      ),
                      const SizedBox(width: 4),
                      Text(
                        'Ví dụ',
                        style: TextStyle(
                          fontFamily: 'Be Vietnam Pro',
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 0.2,
                          color: accent.withAlpha(190),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  ExamplePairs(
                    sentence: example,
                    translation: translation,
                    target: target,
                    highlightColor: theme.brightness == Brightness.dark
                        ? accent
                        : theme.colorScheme.onSurface,
                    sentenceStyle: TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: compact ? 14 : 15,
                      fontWeight: FontWeight.w500,
                      color: theme.colorScheme.onSurface,
                      height: 1.55,
                    ),
                    translationStyle: TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: compact ? 12 : 13,
                      fontStyle: FontStyle.italic,
                      height: 1.5,
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
          ],
          SynonymBlock(
            common: commonSynonyms,
            accent: accent,
          ),
          if (example.isNotEmpty) ...[
            SizedBox(height: compact ? 8 : 12),
            Row(
              children: [
                GestureDetector(
                  onTap: onSpeak,
                  child: Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: accent.withAlpha(25),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Icon(Icons.volume_up_rounded, color: accent, size: 22),
                  ),
                ),
                const SizedBox(width: 8),
                Flexible(
                  child: Text(
                    'Nghe phát âm câu ví dụ',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 12,
                      color: theme.colorScheme.outline,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
