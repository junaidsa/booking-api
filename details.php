<?php
// Details now render in index.php (same UI as the WordPress plugin).
header('Location: index.php' . (isset($_GET['id']) ? '?' . http_build_query($_GET) : ''));
exit;
