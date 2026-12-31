import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lingoflow/widgets/flip_word_card.dart';
import 'package:lingoflow/widgets/word_meta_badges.dart';

const _longWord = 'antidisestablishmentarianism supercalifragilistic';
const _longMeaning =
    'Nghia rat dai de kiem tra tran man hinh dien thoai nho voi nhieu chu lien tiep nhau khong ngat';
const _longExample =
    'This is a very long example sentence to verify that the back face does not overflow on small screens at all.';
const _longTranslation =
    'Ban dich rat dai de kiem tra ellipsis tren man hinh hep khong bi tran layout.';

/// Vi du dai nhu cau that (2 cau, nhieu menh de) — truoc day bi cat o 3 dong.
const _hugeExample =
    'The committee spent several hours debating whether the proposed amendment, '
    'which would have fundamentally changed how local councils fund public '
    'libraries, community centres and youth programmes across the whole region, '
    'should be put to a vote before the end of the current legislative session.';

/// Ban dich tuong ung cung dai — truoc day bi cat o 2 dong.
const _hugeTranslation =
    'Uy ban da danh nhieu gio de tranh luan lieu ban sua doi duoc de xuat, '
    'ban nay se thay doi co ban cach hoi dong dia phuong tai tro cho thu vien cong, '
    'trung tam cong dong va cac chuong trinh thanh thieu nien trong toan khu vuc, '
    'co nen duoc dua ra bieu quyet truoc khi ket thuc ky hop phap ly hien tai hay khong.';

Widget _card({
  required bool flipped,
  String word = _longWord,
  String example = _longExample,
  String? exampleTranslation = _longTranslation,
  String meaning = _longMeaning,
}) =>
    MaterialApp(
      home: Scaffold(
        body: SingleChildScrollView(
          child: FlipWordCard(
            isFlipped: flipped,
            word: word,
            pronunciation: 'pronunciation-very-long-test',
            meaning: meaning,
            wordType: 'noun',
            topicTag: 'chu de rat dai de test tran man hinh',
            metaLabel: 'Test List',
            createdLabel: '3 ngay truoc',
            example: example,
            exampleTranslation: exampleTranslation,
            exampleTarget: 'example',
            accent: const Color(0xFF6366F1),
            isFavorite: true,
            onTap: () {},
            onLongPress: () {},
            onSpeak: () {},
          ),
        ),
      ),
    );

/// Doan van ban da render chua [needle] — dung de kiem tra co bi cat dong khong.
RenderParagraph _paragraphWith(WidgetTester tester, String needle) {
  final finder = find.byWidgetPredicate(
    (w) => w is RichText && w.text.toPlainText().contains(needle),
  );
  expect(finder, findsOneWidget);
  return tester.renderObject<RenderParagraph>(finder);
}

void main() {
  testWidgets('mat truoc FlipWordCard khong overflow o 320px', (tester) async {
    tester.view.physicalSize = const Size(320, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(_card(flipped: false));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(_paragraphWith(tester, _longWord).didExceedMaxLines, isFalse);
  });

  testWidgets('mat sau FlipWordCard khong overflow o 320px', (tester) async {
    tester.view.physicalSize = const Size(320, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(_card(flipped: true));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(_paragraphWith(tester, _longWord).didExceedMaxLines, isFalse);
    expect(find.textContaining('Nghia rat dai'), findsOneWidget);
    expect(find.textContaining('Ban dich rat dai'), findsOneWidget);
  });

  testWidgets('a long unbroken word wraps and shows its last letter', (tester) async {
    tester.view.physicalSize = const Size(320, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    final word = 'supercalifragilisticexpialidocious' * 3;
    await tester.pumpWidget(_card(flipped: false, word: word));
    await tester.pumpAndSettle();

    final paragraph = _paragraphWith(tester, word);
    final lastLetter = paragraph.getBoxesForSelection(
      TextSelection(baseOffset: word.length - 1, extentOffset: word.length),
    ).single;
    expect(paragraph.didExceedMaxLines, isFalse);
    expect(lastLetter.right, lessThanOrEqualTo(paragraph.size.width));
    expect(lastLetter.bottom, lessThanOrEqualTo(paragraph.size.height));
  });

  testWidgets('mat sau hien day du vi du dai, khong cat bot o 320px',
      (tester) async {
    tester.view.physicalSize = const Size(320, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      _card(flipped: true, example: _hugeExample, exampleTranslation: _hugeTranslation),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(
      _paragraphWith(tester, 'legislative session').didExceedMaxLines,
      isFalse,
      reason: 'Cau vi du dai phai hien thi du, khong bi ellipsis.',
    );
  });

  testWidgets('mat sau hien day du ban dich dai, khong cat bot o 320px',
      (tester) async {
    tester.view.physicalSize = const Size(320, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      _card(flipped: true, example: _hugeExample, exampleTranslation: _hugeTranslation),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(
      _paragraphWith(tester, 'ky hop phap ly hien tai').didExceedMaxLines,
      isFalse,
      reason: 'Ban dich dai phai hien thi du, khong bi ellipsis.',
    );
  });

  testWidgets('mat sau hien day du nghia dai, khong cat bot o 320px',
      (tester) async {
    tester.view.physicalSize = const Size(320, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    const hugeMeaning =
        'Nghia cua tu nay rat dai, gom nhieu ve nghia khac nhau ma nguoi hoc can doc '
        'het de hieu dung ngu canh su dung, khong the cat bot o bon dong tren man '
        'hinh dien thoai nho vi se lam mat thong tin quan trong cua tu vung.';
    await tester.pumpWidget(_card(flipped: true, meaning: hugeMeaning));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(
      _paragraphWith(tester, 'mat thong tin quan trong').didExceedMaxLines,
      isFalse,
      reason: 'Nghia dai phai hien thi du, khong bi ellipsis.',
    );
  });

  testWidgets('shows each example directly above its own translation', (tester) async {
    const first = 'I held you up at the door.';
    const second = 'We got held up in traffic.';
    await tester.pumpWidget(_card(
      flipped: true,
      word: 'hold someone up / get held up',
      example: '$first\n$second',
      exampleTranslation: 'Tôi đã làm bạn chậm lại.\nChúng tôi bị kẹt xe.',
    ));
    await tester.pumpAndSettle();

    double top(String text) => tester.getTopLeft(find.text(text)).dy;
    expect(top(first), lessThan(top('→ Tôi đã làm bạn chậm lại.')));
    expect(top('→ Tôi đã làm bạn chậm lại.'), lessThan(top(second)));
    expect(top(second), lessThan(top('→ Chúng tôi bị kẹt xe.')));
  });

  testWidgets('tim yeu thich khong lat the', (tester) async {
    var toggled = 0;
    var tapped = 0;
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: FlipWordCard(
          isFlipped: false,
          word: 'apple',
          pronunciation: 'a',
          meaning: 'tao',
          wordType: 'noun',
          topicTag: '',
          example: '',
          accent: const Color(0xFF6366F1),
          isFavorite: false,
          onToggleFavorite: () => toggled++,
          onTap: () => tapped++,
          onLongPress: () {},
          onSpeak: () {},
        ),
      ),
    ));
    await tester.tap(find.byIcon(Icons.favorite_border_rounded));
    await tester.pump();
    expect(toggled, 1);
    expect(tapped, 0);
  });

  testWidgets('slot metaBadges hien tren mat truoc, cham chip khong lat the', (
    tester,
  ) async {
    var flippedTaps = 0;
    var levelTaps = 0;
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: FlipWordCard(
          isFlipped: false,
          word: 'apple',
          pronunciation: 'a',
          meaning: 'tao',
          wordType: 'noun',
          topicTag: '',
          example: '',
          accent: const Color(0xFF6366F1),
          onTap: () => flippedTaps++,
          onLongPress: () {},
          onSpeak: () {},
          metaBadges: WordMetaBadges(
            commonness: 8,
            wordLevel: 'B2',
            onTapLevel: () => levelTaps++,
          ),
        ),
      ),
    ));
    expect(find.text('B2'), findsOneWidget);
    expect(find.text('8/10'), findsOneWidget);

    await tester.tap(find.text('B2'));
    await tester.pump();
    expect(levelTaps, 1);
    expect(flippedTaps, 0);
  });
}
