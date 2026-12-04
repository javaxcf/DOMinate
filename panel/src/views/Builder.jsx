import React, { useState, useEffect, useRef } from 'react';
import { getHooklets } from '../api';

const BUILDER_TABS = [
  { key: 'phishing',       label: 'Phishing' },
  { key: 'html_smuggling', label: 'HTML Smuggling' },
  { key: 'xss_payload',    label: 'XSS Payload' },
  { key: 'svg_payload',    label: 'SVG' },
  { key: 'redirect_chain', label: 'Redirect Chain' },
  { key: 'qr_generator',   label: 'QR Code' },
  { key: 'watering_hole',  label: 'Watering Hole' },
  { key: 'bitb_builder',   label: 'Browser-in-Browser' },
];

const ENCODING_OPTIONS = [
  'base64', 'url', 'html_entity', 'unicode', 'hex', 'double_url', 'jsfuck',
];

function getApiBaseUrl() {
  return import.meta.env.VITE_API_BASE || '';
}

export default function Builder() {
  const [activeTab, setActiveTab] = useState('phishing');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(null);
  const [output, setOutput] = useState(null);

  // Hooklet selection
  const [hooklets, setHooklets] = useState([]);
  const [selectedHooklet, setSelectedHooklet] = useState('');
  const c2UrlRef = useRef('');

  // Common params
  const [hookUrl, setHookUrl] = useState('');
  const [obfuscation, setObfuscation] = useState(2);

  useEffect(() => {
    const token = localStorage.getItem('dominate_token');
    const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
    Promise.all([
      fetch('/api/v1/config/c2-url', { headers: authHeaders }).then(r => r.json()).then(d => d.url).catch(() => ''),
      getHooklets().then(d => d?.hooklets ?? (Array.isArray(d) ? d : [])).catch(() => []),
    ]).then(([c2Url, list]) => {
      const base = c2Url || window.location.origin;
      c2UrlRef.current = base;
      setHooklets(list);
      if (list.length > 0) {
        setSelectedHooklet(list[0].id);
        setHookUrl(`${base}/api/v1/hooklets/${list[0].id}/payload`);
      }
    });
  }, []);

  // Phishing
  const [phishTargetUrl, setPhishTargetUrl] = useState('');

  // HTML Smuggling
  const [smugglingDecoy, setSmugglingDecoy] = useState('invoice');
  const [smugglingFilename, setSmugglingFilename] = useState('');

  // XSS Payload
  const [xssVariant, setXssVariant] = useState('all');
  const [xssEncoding, setXssEncoding] = useState([]);
  const [xssContext, setXssContext] = useState('none');

  // SVG
  const [svgTemplate, setSvgTemplate] = useState('chart');

  // Redirect Chain
  const [redirectHops, setRedirectHops] = useState(3);
  const [redirectDomains, setRedirectDomains] = useState('');

  // QR Code
  const [qrLandingTemplate, setQrLandingTemplate] = useState('wifi');
  const [qrLogoUrl, setQrLogoUrl] = useState('');

  // Watering Hole
  const [wateringVariant, setWateringVariant] = useState('all');

  // BitB
  const [bitbTemplate, setBitbTemplate] = useState('google');
  const [bitbTargetUrl, setBitbTargetUrl] = useState('');

  function toggleEncoding(enc) {
    setXssEncoding((prev) =>
      prev.includes(enc) ? prev.filter((e) => e !== enc) : [...prev, enc]
    );
  }

  function buildParams() {
    const base = { hook_url: hookUrl, obfuscation };
    switch (activeTab) {
      case 'phishing':
        return { ...base, params: { target_url: phishTargetUrl } };
      case 'html_smuggling':
        return { ...base, params: { decoy_template: smugglingDecoy, filename: smugglingFilename } };
      case 'xss_payload':
        return { ...base, params: { variant: xssVariant, encoding_chain: xssEncoding, context: xssContext } };
      case 'svg_payload':
        return { ...base, params: { svg_template: svgTemplate } };
      case 'redirect_chain':
        return { ...base, params: { hops: redirectHops, domains: redirectDomains.split('\n').filter(Boolean) } };
      case 'qr_generator':
        return { ...base, params: { landing_template: qrLandingTemplate, logo_url: qrLogoUrl } };
      case 'watering_hole':
        return { ...base, params: { variant: wateringVariant } };
      case 'bitb_builder':
        return { ...base, params: { template: bitbTemplate, target_url: bitbTargetUrl } };
      default:
        return { ...base, params: {} };
    }
  }

  async function handleGenerate() {
    setGenerating(true);
    setError(null);
    setOutput(null);
    try {
      const token = localStorage.getItem('dominate_token');
      const params = buildParams();
      if (!params.hook_url) {
        throw new Error('Hook URL is required — select a hooklet or enter a URL manually');
      }
      const res = await fetch(`${getApiBaseUrl()}/api/v1/builders/${activeTab}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(params),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Build failed (HTTP ${res.status})`);
      }
      const data = await res.json();
      setOutput(data);
    } catch (err) {
      setError(err.message || 'Builder API endpoint not available yet');
    } finally {
      setGenerating(false);
    }
  }

  function handleCopy() {
    if (!output) return;
    const text = typeof output === 'string' ? output : (output.output_content || output.code || output.html || output.payload || JSON.stringify(output, null, 2));
    navigator.clipboard.writeText(text).catch(() => {});
  }

  function handleDownload() {
    if (!output) return;

    if (output.download_url) {
      const a = document.createElement('a');
      a.href = `${getApiBaseUrl()}${output.download_url}`;
      a.download = output.download_url.split('/').pop() || `${activeTab}_payload`;
      a.click();
      return;
    }

    const text = typeof output === 'string' ? output : (output.output_content || output.code || output.html || output.payload || JSON.stringify(output, null, 2));
    const EXT_MAP = { svg_payload: 'svg', xss_payload: 'txt', watering_hole: 'js' };
    const ext = EXT_MAP[activeTab] || 'html';
    const blob = new Blob([text], { type: ext === 'html' ? 'text/html' : 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTab}_payload.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const inputClass =
    'w-full px-3 py-2 bg-neutral-900 border border-gray-700 rounded-md text-gray-200 text-sm focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/30';

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-gray-200">Delivery Builder</h2>
        <p className="text-gray-500 text-sm mt-1">
          Generate delivery payloads for initial access vectors
        </p>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-800 rounded-lg px-4 py-2 text-red-400 text-sm">
          {error}
          <button onClick={() => setError(null)} className="ml-3 text-red-500 hover:text-red-300">&times;</button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 bg-gray-900 border border-gray-800 rounded-lg p-1">
        {BUILDER_TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => { setActiveTab(tab.key); setOutput(null); setError(null); }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              activeTab === tab.key
                ? 'bg-red-600 text-white'
                : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
            Parameters
          </h3>

          {/* Hooklet selector */}
          <div>
            <label className="block text-sm text-gray-400 mb-1">Hooklet</label>
            <select
              value={selectedHooklet}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedHooklet(id);
                if (id) {
                  const base = c2UrlRef.current || window.location.origin;
                  setHookUrl(`${base}/api/v1/hooklets/${id}/payload`);
                }
              }}
              className={inputClass}
            >
              <option value="">-- Select a hooklet --</option>
              {hooklets.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.modules?.length ?? 0} modules)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1">
              Hook URL
              <span className="text-gray-600 text-xs ml-2">(auto-filled from hooklet, or set manually)</span>
            </label>
            <input type="text" value={hookUrl} onChange={(e) => setHookUrl(e.target.value)} className={inputClass} />
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1">
              Obfuscation Level: <span className="text-red-400 font-mono">{obfuscation}</span>
            </label>
            <input
              type="range"
              min={1}
              max={3}
              value={obfuscation}
              onChange={(e) => setObfuscation(parseInt(e.target.value))}
              className="w-full accent-red-500"
            />
            <div className="flex justify-between text-xs text-gray-600 mt-0.5">
              <span>1 - Minify</span>
              <span>2 - Variable Morph</span>
              <span>3 - Full</span>
            </div>
          </div>

          <hr className="border-gray-800" />

          {/* Tab-specific fields */}
          {activeTab === 'phishing' && (
            <div>
              <label className="block text-sm text-gray-400 mb-1">Target URL to Clone</label>
              <input
                type="text"
                value={phishTargetUrl}
                onChange={(e) => setPhishTargetUrl(e.target.value)}
                className={inputClass}
                placeholder="https://target-login.example.com"
              />
            </div>
          )}

          {activeTab === 'html_smuggling' && (
            <>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Decoy Template</label>
                <select value={smugglingDecoy} onChange={(e) => setSmugglingDecoy(e.target.value)} className={inputClass}>
                  <option value="invoice">Invoice</option>
                  <option value="document">Document</option>
                  <option value="security">Security Alert</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Filename</label>
                <input
                  type="text"
                  value={smugglingFilename}
                  onChange={(e) => setSmugglingFilename(e.target.value)}
                  className={inputClass}
                  placeholder="document.html"
                />
              </div>
            </>
          )}

          {activeTab === 'xss_payload' && (
            <>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Variant</label>
                <select value={xssVariant} onChange={(e) => setXssVariant(e.target.value)} className={inputClass}>
                  <option value="all">All</option>
                  <option value="script">Script Tag</option>
                  <option value="img">IMG Tag</option>
                  <option value="svg">SVG</option>
                  <option value="event">Event Handler</option>
                  <option value="iframe">IFrame</option>
                  <option value="meta">Meta Redirect</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-2">Encoding Chain</label>
                <div className="flex flex-wrap gap-2">
                  {ENCODING_OPTIONS.map((enc) => (
                    <label
                      key={enc}
                      className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs cursor-pointer transition-colors ${
                        xssEncoding.includes(enc)
                          ? 'bg-red-900/50 text-red-400 border border-red-800'
                          : 'bg-gray-800 text-gray-500 border border-gray-700 hover:text-gray-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={xssEncoding.includes(enc)}
                        onChange={() => toggleEncoding(enc)}
                        className="accent-red-500 w-3 h-3"
                      />
                      {enc}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Injection Context</label>
                <select value={xssContext} onChange={(e) => setXssContext(e.target.value)} className={inputClass}>
                  <option value="none">None (raw)</option>
                  <option value="attribute">HTML Attribute</option>
                  <option value="script">Inside Script</option>
                  <option value="template">Template Literal</option>
                </select>
              </div>
            </>
          )}

          {activeTab === 'svg_payload' && (
            <div>
              <label className="block text-sm text-gray-400 mb-1">SVG Template</label>
              <select value={svgTemplate} onChange={(e) => setSvgTemplate(e.target.value)} className={inputClass}>
                <option value="chart">Chart</option>
                <option value="diagram">Diagram</option>
                <option value="icon">Icon</option>
              </select>
            </div>
          )}

          {activeTab === 'redirect_chain' && (
            <>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Number of Hops</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={redirectHops}
                  onChange={(e) => setRedirectHops(parseInt(e.target.value) || 1)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Redirect Domains (one per line)</label>
                <textarea
                  value={redirectDomains}
                  onChange={(e) => setRedirectDomains(e.target.value)}
                  rows={4}
                  className={`${inputClass} resize-none font-mono`}
                  placeholder={"https://redir1.example.com\nhttps://redir2.example.com"}
                />
              </div>
            </>
          )}

          {activeTab === 'qr_generator' && (
            <>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Landing Page Template</label>
                <select value={qrLandingTemplate} onChange={(e) => setQrLandingTemplate(e.target.value)} className={inputClass}>
                  <option value="wifi">WiFi Connect</option>
                  <option value="event">Event Check-in</option>
                  <option value="payment">Payment Confirmation</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Logo URL (optional)</label>
                <input
                  type="text"
                  value={qrLogoUrl}
                  onChange={(e) => setQrLogoUrl(e.target.value)}
                  className={inputClass}
                  placeholder="https://example.com/logo.png"
                />
              </div>
            </>
          )}

          {activeTab === 'watering_hole' && (
            <div>
              <label className="block text-sm text-gray-400 mb-1">Injection Variant</label>
              <select value={wateringVariant} onChange={(e) => setWateringVariant(e.target.value)} className={inputClass}>
                <option value="all">All</option>
                <option value="script_tag">Script Tag</option>
                <option value="dom">DOM Manipulation</option>
                <option value="xhr">XHR Intercept</option>
              </select>
            </div>
          )}

          {activeTab === 'bitb_builder' && (
            <>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Login Template</label>
                <select value={bitbTemplate} onChange={(e) => setBitbTemplate(e.target.value)} className={inputClass}>
                  <option value="google">Google</option>
                  <option value="microsoft">Microsoft</option>
                  <option value="apple">Apple</option>
                  <option value="generic">Generic</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Target URL</label>
                <input
                  type="text"
                  value={bitbTargetUrl}
                  onChange={(e) => setBitbTargetUrl(e.target.value)}
                  className={inputClass}
                  placeholder="https://accounts.google.com/signin"
                />
              </div>
            </>
          )}

          <button
            onClick={handleGenerate}
            disabled={generating}
            className="w-full px-4 py-2 bg-red-600 hover:bg-red-500 disabled:bg-gray-700 disabled:text-gray-500
                       text-white text-sm font-medium rounded-md transition-colors
                       focus:outline-none focus:ring-2 focus:ring-red-500/50"
          >
            {generating ? 'Generating...' : 'Generate Payload'}
          </button>
        </div>

        {/* Output */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
            Output
          </h3>

          {!output && !error && (
            <div className="text-center py-16 text-gray-600 text-sm">
              Configure parameters and click Generate to create a payload.
            </div>
          )}

          {output && (
            <>
              {activeTab === 'svg_payload' && output.output_content && (
                <div className="bg-white rounded-md p-4 flex justify-center">
                  <div dangerouslySetInnerHTML={{ __html: output.output_content.replace(/<script[\s\S]*?<\/script>/gi, '') }} />
                </div>
              )}

              {activeTab === 'qr_generator' && output.download_url && (
                <div className="bg-white rounded-md p-6 flex flex-col items-center gap-3">
                  <img
                    src={`${getApiBaseUrl()}${output.download_url}`}
                    alt="QR Code"
                    className="max-w-[250px]"
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                  {output.artifacts?.find(a => a.type === 'landing_url')?.url && (
                    <p className="text-xs text-gray-600 font-mono break-all">
                      {output.artifacts.find(a => a.type === 'landing_url').url}
                    </p>
                  )}
                </div>
              )}

              <pre className="bg-neutral-900 border border-gray-700 rounded-md p-4 text-xs text-green-400 font-mono overflow-x-auto max-h-96 overflow-y-auto whitespace-pre-wrap">
                {typeof output === 'string' ? output : (output.output_content || output.code || output.html || output.payload || JSON.stringify(output, null, 2))}
              </pre>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopy}
                  className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded transition-colors"
                >
                  Copy to Clipboard
                </button>
                <button
                  onClick={handleDownload}
                  className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded transition-colors"
                >
                  Download File
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
