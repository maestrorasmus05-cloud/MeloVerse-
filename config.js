/* MeloVerse public configuration.
   Restrict the YouTube API key to this site's HTTP referrers and YouTube Data API v3 in Google Cloud.
   Never put private OAuth client secrets or bearer tokens here. */
window.MELOVERSE_CONFIG = {
  youtubeApiEndpoint: "https://www.googleapis.com/youtube/v3/search",
  youtubeApiKey: "",
  youtubeRegion: "UG",
  youtubeMaxResults: 24,
  radioDirectoryEndpoint: "https://de1.api.radio-browser.info/json/stations/search",
  radioLimit: 30
};
