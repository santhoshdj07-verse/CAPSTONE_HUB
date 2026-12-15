-- Capstone Hub schema (MySQL 8 / MariaDB). Loaded automatically by docker-compose on first start.
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  role ENUM('student','guide','admin') NOT NULL,
  password_hash VARCHAR(200) NOT NULL,
  status ENUM('pending','active','rejected','disabled') NOT NULL DEFAULT 'pending',
  must_change_password TINYINT(1) NOT NULL DEFAULT 0,
  github_username VARCHAR(39) NULL UNIQUE,
  approved_by INT NULL,
  approved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_approver FOREIGN KEY (approved_by) REFERENCES users(id)
);

-- team_code (CH-A-001) is the unique team id used for progress checking and marks.
CREATE TABLE IF NOT EXISTS teams (
  id INT AUTO_INCREMENT PRIMARY KEY,
  team_code VARCHAR(16) NULL UNIQUE,
  section CHAR(1) NULL,
  method ENUM('git','viva','manual') NULL,
  repo_url VARCHAR(200) NULL,
  title VARCHAR(120) NOT NULL,
  abstract TEXT NOT NULL,
  domain VARCHAR(60) NOT NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  similarity_note VARCHAR(500) NULL,
  review_note VARCHAR(500) NULL,
  created_by INT NOT NULL,
  reviewed_by INT NULL,
  guide_id INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_teams_creator FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT fk_teams_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id),
  CONSTRAINT fk_teams_guide FOREIGN KEY (guide_id) REFERENCES users(id)
);

-- A student can belong to only one team (user_id is unique). Rejected teams lose their members.
CREATE TABLE IF NOT EXISTS team_members (
  team_id INT NOT NULL,
  user_id INT NOT NULL UNIQUE,
  PRIMARY KEY (team_id, user_id),
  CONSTRAINT fk_tm_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  CONSTRAINT fk_tm_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS outbox (
  id INT AUTO_INCREMENT PRIMARY KEY,
  to_email VARCHAR(120) NOT NULL,
  subject VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  sent TINYINT(1) NOT NULL DEFAULT 0,
  error VARCHAR(300) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Admin-editable settings (section->method mapping, guide capacity, review window dates). Values are JSON.
CREATE TABLE IF NOT EXISTS settings (
  k VARCHAR(40) PRIMARY KEY,
  v TEXT NOT NULL
);

-- What the guide checked for one team in one review. Locked once status = 'verified'.
CREATE TABLE IF NOT EXISTS review_evidence (
  team_id INT NOT NULL,
  review_id VARCHAR(8) NOT NULL,
  data TEXT NOT NULL,
  status ENUM('draft','verified') NOT NULL DEFAULT 'draft',
  verified_by INT NULL,
  verified_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (team_id, review_id),
  CONSTRAINT fk_ev_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  CONSTRAINT fk_ev_verifier FOREIGN KEY (verified_by) REFERENCES users(id)
);

-- Marks for one team in one review (only possible after the evidence is verified).
CREATE TABLE IF NOT EXISTS review_marks (
  team_id INT NOT NULL,
  review_id VARCHAR(8) NOT NULL,
  marks DECIMAL(5,1) NOT NULL,
  breakdown TEXT NULL,                 -- JSON: marks per rubric criterion
  remarks VARCHAR(500) NULL,
  entered_by INT NOT NULL,
  entered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (team_id, review_id),
  CONSTRAINT fk_mk_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  CONSTRAINT fk_mk_user FOREIGN KEY (entered_by) REFERENCES users(id)
);

-- Profile photos (set only by the admin). Small JPEG/PNG/WebP, kept in a separate table so user lists stay light.
CREATE TABLE IF NOT EXISTS user_photos (
  user_id INT PRIMARY KEY,
  mime VARCHAR(20) NOT NULL,
  data MEDIUMBLOB NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_photo_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- "Forgot password": only a hash of the one-time token is stored; it expires after 30 minutes.
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash CHAR(64) PRIMARY KEY,
  user_id INT NOT NULL,
  expires_at DATETIME NOT NULL,
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
