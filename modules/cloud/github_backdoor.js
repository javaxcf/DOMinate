// Create GitHub PATs or deploy keys via authenticated session
(async function(args, report) {
  var result = { type: null, token: null, scopes: [], success: false, error: null };
  args = args || {};

  function getCsrfToken(html) {
    var match = html.match(/name="authenticity_token"\s+value="([^"]+)"/);
    if (match) return match[1];
    match = html.match(/<meta\s+name="csrf-token"\s+content="([^"]+)"/);
    if (match) return match[1];
    var metaEl = document.querySelector('meta[name="csrf-token"]');
    if (metaEl) return metaEl.getAttribute('content');
    return null;
  }

  if (args.deploy_key && args.repo) {
    result.type = 'deploy_key';
    try {
      var keySettingsUrl = 'https://github.com/' + args.repo + '/settings/keys/new';
      var keyPageResp = await fetch(keySettingsUrl, { credentials: 'include' });
      if (!keyPageResp.ok) {
        result.error = 'Failed to access deploy key settings: ' + keyPageResp.status;
        return result;
      }
      var keyPageHtml = await keyPageResp.text();
      var csrf = getCsrfToken(keyPageHtml);
      if (!csrf) {
        result.error = 'Could not extract CSRF token from deploy key page';
        return result;
      }

      var keyTitle = args.title || 'ci-deploy-' + Date.now().toString(36);
      var keyData = new URLSearchParams();
      keyData.append('authenticity_token', csrf);
      keyData.append('public_key[title]', keyTitle);
      keyData.append('public_key[key]', args.deploy_key);
      keyData.append('public_key[read_only]', args.read_only === false ? '0' : '1');

      var keyResp = await fetch('https://github.com/' + args.repo + '/settings/keys', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: keyData.toString()
      });

      if (keyResp.status >= 200 && keyResp.status < 400) {
        result.success = true;
        result.keyTitle = keyTitle;
        result.repo = args.repo;
        result.readOnly = args.read_only !== false;
      } else {
        result.error = 'Deploy key creation returned status: ' + keyResp.status;
        try { result.body = (await keyResp.text()).substring(0, 500); } catch(e) {}
      }
    } catch(e) {
      result.error = 'Deploy key creation failed: ' + e.message;
    }
    return result;
  }

  result.type = 'pat';
  try {
    var settingsResp = await fetch('https://github.com/settings/tokens/new', { credentials: 'include' });
    if (!settingsResp.ok) {
      result.error = 'Failed to access token settings: ' + settingsResp.status;
      return result;
    }
    var settingsHtml = await settingsResp.text();
    var csrf = getCsrfToken(settingsHtml);
    if (!csrf) {
      result.error = 'Could not extract CSRF token';
      return result;
    }

    var scopes = args.scopes || ['repo', 'read:org', 'read:user', 'user:email'];
    var description = args.description || 'build-automation-' + Date.now().toString(36);
    var expiration = args.expiration || '90';

    var formData = new URLSearchParams();
    formData.append('authenticity_token', csrf);
    formData.append('oauth_access[description]', description);
    formData.append('oauth_access[default_expires_at]', expiration);
    for (var i = 0; i < scopes.length; i++) {
      formData.append('oauth_access[scopes][]', scopes[i]);
    }

    var tokenResp = await fetch('https://github.com/settings/tokens', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString()
    });

    if (tokenResp.status >= 200 && tokenResp.status < 400) {
      var responseHtml = await tokenResp.text();

      var tokenMatch = responseHtml.match(/ghp_[A-Za-z0-9]{36}/);
      if (!tokenMatch) tokenMatch = responseHtml.match(/github_pat_[A-Za-z0-9_]{82}/);
      if (!tokenMatch) tokenMatch = responseHtml.match(/<code[^>]*>([^<]*(?:ghp_|github_pat_)[^<]*)<\/code>/);

      if (tokenMatch) {
        result.token = tokenMatch[1] || tokenMatch[0];
        result.scopes = scopes;
        result.description = description;
        result.success = true;
      } else {
        result.error = 'Token created but could not extract from response';
        result.success = true;
      }
    } else {
      result.error = 'Token creation returned status: ' + tokenResp.status;
      try { result.body = (await tokenResp.text()).substring(0, 500); } catch(e) {}
    }
  } catch(e) {
    result.error = 'PAT creation failed: ' + e.message;
  }

  return result;
})
