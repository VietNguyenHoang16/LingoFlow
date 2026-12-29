import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:lingoflow/pages/profile_page.dart';
import 'package:lingoflow/services/srs_service.dart';

void main() {
  group('SrsService - Hard nhe vua (xem dap an roi moi nho)', () {
    final srs = SrsService();

    test('Hard 30d -> cap 14d, ease -0.14, giu streak, +1 lapse', () {
      final r = srs.calculateNextReview(
        quality: SrsService.qualityHard,
        currentInterval: 30,
        easeFactor: 2.5,
        correctStreak: 5,
        reviewCount: 10,
      );

      expect(r.newInterval, 14);
      expect(r.newEaseFactor, closeTo(2.36, 0.0001));
      expect(r.newCorrectStreak, 5);
      expect(r.newLapseCount, 1);
    });

    test('Hard 60d -> cap 14d', () {
      final r = srs.calculateNextReview(
        quality: SrsService.qualityHard,
        currentInterval: 60,
        easeFactor: 2.5,
        correctStreak: 5,
        reviewCount: 10,
      );

      expect(r.newInterval, 14);
      expect(r.newLapseCount, 1);
    });

    test('Hard 10d -> 5d, khong +lapse', () {
      final r = srs.calculateNextReview(
        quality: SrsService.qualityHard,
        currentInterval: 10,
        easeFactor: 2.5,
        correctStreak: 5,
        reviewCount: 10,
      );

      expect(r.newInterval, 5);
      expect(r.newLapseCount, 0);
      expect(r.newCorrectStreak, 5);
    });

    test('Hard 4d -> 3d (giu Vague 2d < Hard)', () {
      final r = srs.calculateNextReview(
        quality: SrsService.qualityHard,
        currentInterval: 4,
        easeFactor: 2.5,
        correctStreak: 5,
        reviewCount: 10,
      );

      expect(r.newInterval, 3);
    });

    test('Hard 3 lan lien tiep tren tu cu -> roi vao Leech (cap 4d)', () {
      var interval = 30;
      var ease = 2.5;
      var lapse = 0;
      SrsResult? last;
      for (var i = 0; i < 3; i++) {
        last = srs.calculateNextReview(
          quality: SrsService.qualityHard,
          currentInterval: interval,
          easeFactor: ease,
          correctStreak: 5,
          reviewCount: 10 + i,
          lapseCount: lapse,
        );
        interval = last.newInterval;
        ease = last.newEaseFactor;
        lapse = last.newLapseCount;
      }

      expect(lapse, 3);
      expect(SrsService.isLeech(lapse), isTrue);
      expect(last!.newInterval, lessThanOrEqualTo(4));
    });

    test('Good 30d giu nguyen: 75d, streak +1, reset lapse', () {
      final r = srs.calculateNextReview(
        quality: SrsService.qualityGood,
        currentInterval: 30,
        easeFactor: 2.5,
        correctStreak: 5,
        reviewCount: 10,
        lapseCount: 2,
      );

      expect(r.newInterval, 75);
      expect(r.newCorrectStreak, 6);
      expect(r.newLapseCount, 0);
    });

    test('Vague 30d -> 2d, streak 0, +1 lapse, ease -0.2', () {
      final r = srs.calculateNextReview(
        quality: SrsService.qualityVague,
        currentInterval: 30,
        easeFactor: 2.5,
        correctStreak: 5,
        reviewCount: 10,
      );

      expect(r.newInterval, 2);
      expect(r.newCorrectStreak, 0);
      expect(r.newLapseCount, 1);
      expect(r.newEaseFactor, closeTo(2.3, 0.0001));
    });

    test('Vague tu moi -> 1d (som hon Good 2d)', () {
      final r = srs.calculateNextReview(
        quality: SrsService.qualityVague,
        currentInterval: 0,
        easeFactor: 2.5,
        correctStreak: 0,
        reviewCount: 0,
      );

      expect(r.newInterval, 1);
    });
  });

  group('SrsService - 4 muc luon tang dan Vague < Hard < Good < Easy', () {
    final srs = SrsService();

    int intervalFor(int quality, int currentInterval, {int lapseCount = 0}) =>
        srs
            .calculateNextReview(
              quality: quality,
              currentInterval: currentInterval,
              easeFactor: 2.5,
              correctStreak: 5,
              reviewCount: 10,
              lapseCount: lapseCount,
            )
            .newInterval;

    for (final current in [0, 1, 2, 4, 8, 30, 180]) {
      test('interval $current', () {
        final vague = intervalFor(SrsService.qualityVague, current);
        final hard = intervalFor(SrsService.qualityHard, current);
        final good = intervalFor(SrsService.qualityGood, current);
        final easy = intervalFor(SrsService.qualityEasy, current);

        expect(vague, lessThan(hard));
        expect(hard, lessThan(good));
        // Trần 180 ngày nên Good/Easy có thể bằng nhau ở từ rất già.
        expect(good, lessThanOrEqualTo(easy));
        expect(easy, lessThanOrEqualTo(180));
      });
    }

    test('leech: van khong dao thu tu', () {
      final vague = intervalFor(SrsService.qualityVague, 30, lapseCount: 3);
      final hard = intervalFor(SrsService.qualityHard, 30, lapseCount: 3);
      final good = intervalFor(SrsService.qualityGood, 30, lapseCount: 3);
      final easy = intervalFor(SrsService.qualityEasy, 30, lapseCount: 3);

      expect(vague, lessThan(hard));
      expect(hard, lessThan(good));
      expect(good, lessThanOrEqualTo(easy));
      // Vague/Hard giu trang thai leech nen bi chan 4 ngay; Good/Easy reset lapse.
      expect(hard, lessThanOrEqualTo(SrsService.leechMaxInterval));
    });
  });

  group('SrsService.isDueForReview', () {
    final srs = SrsService();

    test('null va thoi diem qua khu -> due, tuong lai gan -> chua due', () {
      expect(srs.isDueForReview(null), isTrue);
      expect(
        srs.isDueForReview(DateTime.now().subtract(const Duration(minutes: 1))),
        isTrue,
      );
      expect(
        srs.isDueForReview(DateTime.now().add(const Duration(minutes: 30))),
        isFalse,
      );
      expect(
        srs.isDueForReview(DateTime.now().add(const Duration(days: 2))),
        isFalse,
      );
    });
  });

  group('SrsService - chot moc 04:00 sang gio VN (tranh troi gio on)', () {
    final srs = SrsService();

    test('on luc 23:30 gio VN ngay 29/12 (+1d) -> 04:00 gio VN ngay 30/12', () {
      // 23:30 VN (UTC+7) = 16:30 UTC ngay 29/12/2026
      final lateNight = DateTime.utc(2026, 12, 29, 16, 30);
      final r = srs.calculateNextReview(
        quality: SrsService.qualityVague,
        currentInterval: 0,
        easeFactor: 2.5,
        correctStreak: 0,
        reviewCount: 0,
        now: lateNight,
      );

      expect(r.newInterval, 1);
      // 04:00 VN ngay 30/12 = 21:00 UTC ngay 29/12
      expect(r.nextReviewDate.toUtc(), DateTime.utc(2026, 12, 29, 21, 0));
    });

    test('on khuya 01:30 gio VN ngay 30/12 (+1d) -> van hen 04:00 sang 30/12', () {
      // 01:30 VN ngay 30/12 = 18:30 UTC ngay 29/12 (truoc moc 04:00 sang)
      final pastMidnight = DateTime.utc(2026, 12, 29, 18, 30);
      final due = SrsService.nextReviewAt4AmVn(1, now: pastMidnight);

      expect(due.toUtc(), DateTime.utc(2026, 12, 29, 21, 0));
      expect(due.toUtc().isAfter(pastMidnight), isTrue);
    });

    test('on som 04:05 gio VN ngay 30/12 (+1d) -> hen 04:00 sang 31/12', () {
      // 04:05 VN ngay 30/12 = 21:05 UTC ngay 29/12 (da sang ngay hoc moi)
      final earlyMorning = DateTime.utc(2026, 12, 29, 21, 5);
      final due = SrsService.nextReviewAt4AmVn(1, now: earlyMorning);

      expect(due.toUtc(), DateTime.utc(2026, 12, 30, 21, 0));
    });
  });

  group('SrsService.timeUntilReview & kAppVersion tieng Viet co dau', () {
    final srs = SrsService();
    final now = DateTime.utc(2026, 12, 29, 10, 0);

    test('tra ve chuoi tieng Viet co dau dung tung khoang thoi gian', () {
      expect(srs.timeUntilReview(null, now: now), 'Từ mới');
      expect(
        srs.timeUntilReview(now.subtract(const Duration(seconds: 5)), now: now),
        'Đến hạn ôn!',
      );
      expect(
        srs.timeUntilReview(now.add(const Duration(minutes: 25)), now: now),
        'Còn 25 phút',
      );
      expect(
        srs.timeUntilReview(now.add(const Duration(hours: 6)), now: now),
        'Còn 6 giờ',
      );
      expect(
        srs.timeUntilReview(now.add(const Duration(hours: 30)), now: now),
        'Ngày mai',
      );
      expect(
        srs.timeUntilReview(now.add(const Duration(days: 5)), now: now),
        'Sau 5 ngày',
      );
    });

    test('kAppVersion khop voi version trong pubspec.yaml', () {
      final pubspec = File('pubspec.yaml').readAsStringSync();
      final match = RegExp(r'^version:\s*(\S+)', multiLine: true).firstMatch(pubspec);
      expect(match, isNotNull);
      expect(kAppVersion, match!.group(1));
      expect(formatAppVersionLabel('1.1.0+2'), 'Phiên bản 1.1.0 (build 2)');
    });
  });
}
