<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Stays</title>
  <link href="https://fonts.googleapis.com/css2?family=Jost:wght@400;500;600&family=Libre+Bodoni:wght@400;500&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="assets/guesty-booking.css?v=<?= filemtime(__DIR__ . '/assets/guesty-booking.css') ?>">
  <style>body{margin:0;background:#fff}</style>
</head>
<body>
  <?php $g = fn($k) => htmlspecialchars((string)($_GET[$k] ?? ''), ENT_QUOTES); ?>
  <div class="guesty-booking" data-api="rest.php/" data-id="<?= $g('id') ?>" data-check-in="<?= $g('checkIn') ?>" data-check-out="<?= $g('checkOut') ?>"><div class="skel"></div></div>
  <script src="assets/guesty-booking.js?v=<?= filemtime(__DIR__ . '/assets/guesty-booking.js') ?>"></script>
</body>
</html>
