import 'package:flutter/material.dart';

/// Pairs generated sentence and translation lines while preserving the
/// formatting of older examples with unmatched line counts.
class ExamplePairs extends StatelessWidget {
  final String sentence;
  final String? translation;
  final String? target;
  final TextStyle sentenceStyle;
  final TextStyle translationStyle;
  final Color? highlightColor;
  final String translationPrefix;
  final double translationGap;
  final int? maxLines;

  const ExamplePairs({
    super.key,
    required this.sentence,
    this.translation,
    this.target,
    required this.sentenceStyle,
    required this.translationStyle,
    this.highlightColor,
    this.translationPrefix = '→ ',
    this.translationGap = 6,
    this.maxLines,
  });

  Widget _sentence(String text, String highlight, int? limit) {
    final index = highlight.isEmpty
        ? -1
        : text.toLowerCase().indexOf(highlight.toLowerCase());
    final overflow = limit == null ? null : TextOverflow.ellipsis;
    if (index < 0) {
      return Text(
        text,
        style: sentenceStyle,
        maxLines: limit,
        overflow: overflow,
      );
    }
    final end = index + highlight.length;
    return Text.rich(
      TextSpan(
        style: sentenceStyle,
        children: [
          TextSpan(text: text.substring(0, index)),
          TextSpan(
            text: text.substring(index, end),
            style: TextStyle(
              fontWeight: FontWeight.w700,
              color: highlightColor,
            ),
          ),
          TextSpan(text: text.substring(end)),
        ],
      ),
      maxLines: limit,
      overflow: overflow,
    );
  }

  @override
  Widget build(BuildContext context) {
    final translated = (translation ?? '').trim();
    final sentences = sentence.split('\n');
    final translations = translated.split('\n');
    final highlights = (target ?? '').trim().split(' / ');
    final paired =
        sentences.length > 1 &&
        sentences.length == translations.length &&
        sentences.every((line) => line.trim().isNotEmpty) &&
        translations.every((line) => line.trim().isNotEmpty);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        if (paired)
          for (var i = 0; i < sentences.length; i++) ...[
            if (i > 0) const SizedBox(height: 10),
            _sentence(
              sentences[i],
              highlights.length == sentences.length ? highlights[i] : '',
              null,
            ),
            SizedBox(height: translationGap),
            Text(translationPrefix + translations[i], style: translationStyle),
          ]
        else ...[
          _sentence(sentence, (target ?? '').trim(), maxLines),
          if (translated.isNotEmpty) ...[
            SizedBox(height: translationGap),
            Text('$translationPrefix$translated', style: translationStyle),
          ],
        ],
      ],
    );
  }
}
