// Predefined admin sign-in. The admin ID and a SHA-256 hash of the password are
// checked in the browser. The plain password is not stored in this repo.
// Saving in /admin.html commits content.json to this GitHub repo. The GitHub token
// is typed in by the admin and kept only in that browser tab (sessionStorage).
window.PORTFOLIO_CMS = {
  adminEmail: 'ankittiwarione86@gmail.com',
  github: {
    owner: 'AnkitTiwari9691',
    repo: 'portfolio',
    branch: 'main',
    path: 'content.json'
  }
};
