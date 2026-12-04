import React, { useEffect, useState, useCallback } from 'react';
import {
  getHooklets, deployHooklet, undeployHooklet,
  importHookletYaml, getHookletTemplates,
} from '../api';

const STATUS_COLORS = {
  running:  'bg-green-500',
  stopped:  'bg-gray-500',
  compiled: 'bg-yellow-500',
  draft:    'bg-gray-500',
  error:    'bg-red-500',
};

const CATEGORY_ICONS = {
  proxy:     { icon: '🔀', color: 'border-red-800 bg-red-950/30' },
  phishing:  { icon: '🎣', color: 'border-orange-800 bg-orange-950/30' },
  xss:       { icon: '💉', color: 'border-yellow-800 bg-yellow-950/30' },
  injection: { icon: '🔧', color: 'border-blue-800 bg-blue-950/30' },
  community: { icon: '👥', color: 'border-gray-700 bg-gray-900' },
};

export default function Listeners() {
  const [hooklets, setHooklets] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionLoading, setActionLoading] = useState({});
  const [importing, setImporting] = useState(null);
  const [tab, setTab] = useState('active');

  const fetchData = useCallback(async () => {
    try {
      const [hData, tData] = await Promise.all([
        getHooklets().catch(() => ({ hooklets: [] })),
        getHookletTemplates().catch(() => ({ templates: [] })),
      ]);
      setHooklets(hData.hooklets || []);
      setTemplates(tData.templates || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10000);
    return () => clearInterval(interval);
  }, [fetchData]);

  async function handleDeploy(id) {
    setActionLoading((prev) => ({ ...prev, [id]: 'deploying' }));
    try {
      await deployHooklet(id);
      await fetchData();
    } catch (err) {
      setError(`Deploy failed: ${err.message}`);
    } finally {
      setActionLoading((prev) => ({ ...prev, [id]: null }));
    }
  }

  async function handleUndeploy(id) {
    setActionLoading((prev) => ({ ...prev, [id]: 'stopping' }));
    try {
      await undeployHooklet(id);
      await fetchData();
    } catch (err) {
      setError(`Undeploy failed: ${err.message}`);
    } finally {
      setActionLoading((prev) => ({ ...prev, [id]: null }));
    }
  }

  async function handleImportTemplate(yamlPath) {
    setImporting(yamlPath);
    setError(null);
    try {
      await importHookletYaml(yamlPath);
      await fetchData();
      setTab('active');
    } catch (err) {
      setError(`Import failed: ${err.message}`);
    } finally {
      setImporting(null);
    }
  }

  const proxyHooklets = hooklets.filter((h) => h.type === 'proxy');
  const running = proxyHooklets.filter((h) => h.status === 'running');
  const stopped = proxyHooklets.filter((h) => h.status !== 'running');

  const importedNames = new Set(hooklets.map((h) => h.name));

  const templatesByCategory = {};
  for (const t of templates) {
    if (!templatesByCategory[t.category]) templatesByCategory[t.category] = [];
    templatesByCategory[t.category].push(t);
  }
  const categories = Object.keys(templatesByCategory).sort((a, b) => {
    const order = ['proxy', 'phishing', 'xss', 'injection', 'community'];
    return (order.indexOf(a) === -1 ? 99 : order.indexOf(a)) - (order.indexOf(b) === -1 ? 99 : order.indexOf(b));
  });

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center h-64">
        <span className="text-gray-500">Loading listeners...</span>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-200">Listeners</h2>
        <p className="text-gray-500 text-sm mt-1">
          Deploy reverse proxy hooklets that MITM target sites, inject hooks and capture credentials automatically
        </p>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-800 rounded-lg px-4 py-2 text-red-400 text-sm">
          {error}
          <button onClick={() => setError(null)} className="ml-3 text-red-500 hover:text-red-300">&times;</button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide">Running</p>
          <p className="text-3xl font-bold mt-1 font-mono text-green-400">{running.length}</p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide">Proxy Hooklets</p>
          <p className="text-3xl font-bold mt-1 font-mono text-cyan-400">{proxyHooklets.length}</p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide">Creds Captured</p>
          <p className="text-3xl font-bold mt-1 font-mono text-red-400">
            {proxyHooklets.reduce((s, h) => s + (h.creds_captured || 0), 0)}
          </p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide">Tokens Captured</p>
          <p className="text-3xl font-bold mt-1 font-mono text-purple-400">
            {proxyHooklets.reduce((s, h) => s + (h.tokens_captured || 0), 0)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-900 border border-gray-800 rounded-lg p-1 w-fit">
        {[
          { key: 'active', label: `Deployments${proxyHooklets.length ? ` (${proxyHooklets.length})` : ''}` },
          { key: 'templates', label: `Templates (${templates.length})` },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
              tab === t.key
                ? 'bg-red-600 text-white'
                : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ---- Deployments Tab ---- */}
      {tab === 'active' && (
        <div className="space-y-6">
          {/* Running */}
          {running.length > 0 && (
            <div>
              <h3 className="text-sm font-medium text-green-400 uppercase tracking-wide mb-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                Running
              </h3>
              <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
                {running.map((h) => (
                  <ProxyCard
                    key={h.id}
                    hooklet={h}
                    actionLoading={actionLoading[h.id]}
                    onDeploy={handleDeploy}
                    onUndeploy={handleUndeploy}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Stopped */}
          {stopped.length > 0 && (
            <div>
              <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide mb-3">
                Ready to Deploy
              </h3>
              <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
                {stopped.map((h) => (
                  <ProxyCard
                    key={h.id}
                    hooklet={h}
                    actionLoading={actionLoading[h.id]}
                    onDeploy={handleDeploy}
                    onUndeploy={handleUndeploy}
                  />
                ))}
              </div>
            </div>
          )}

          {proxyHooklets.length === 0 && (
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-12 text-center">
              <p className="text-gray-400 text-lg mb-2">No proxy hooklets yet</p>
              <p className="text-gray-600 text-sm mb-4">
                Import a template to create a reverse proxy that auto-injects hooks and captures credentials.
              </p>
              <button
                onClick={() => setTab('templates')}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-sm font-medium rounded-md transition-colors"
              >
                Browse Templates
              </button>
            </div>
          )}
        </div>
      )}

      {/* ---- Templates Tab ---- */}
      {tab === 'templates' && (
        <div className="space-y-6">
          {categories.map((cat) => {
            const catInfo = CATEGORY_ICONS[cat] || CATEGORY_ICONS.community;
            return (
              <div key={cat}>
                <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide mb-3 flex items-center gap-2">
                  <span>{catInfo.icon}</span>
                  {cat}
                  <span className="text-gray-600 text-xs font-normal">({templatesByCategory[cat].length})</span>
                </h3>
                <div className="grid gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                  {templatesByCategory[cat].map((tpl) => {
                    const alreadyImported = importedNames.has(tpl.name);
                    const isImporting = importing === tpl.yaml_path;
                    return (
                      <div
                        key={tpl.yaml_path}
                        className={`border rounded-lg p-4 space-y-3 ${catInfo.color}`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="text-sm font-semibold text-gray-200">{tpl.name}</h4>
                            <span className={`inline-block mt-1 px-1.5 py-0.5 rounded text-xs font-mono ${
                              tpl.type === 'proxy'
                                ? 'bg-red-900/50 text-red-400'
                                : 'bg-gray-800 text-gray-400'
                            }`}>
                              {tpl.type}
                            </span>
                          </div>
                        </div>

                        {tpl.target_domains && tpl.target_domains.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {tpl.target_domains.map((d) => (
                              <span key={d} className="px-1.5 py-0.5 bg-gray-800/80 text-gray-400 text-xs rounded font-mono">
                                {d}
                              </span>
                            ))}
                          </div>
                        )}

                        {tpl.auto_modules && tpl.auto_modules.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {tpl.auto_modules.map((m) => (
                              <span key={m} className="px-1.5 py-0.5 bg-gray-900/60 text-gray-500 text-xs rounded">
                                {m}
                              </span>
                            ))}
                          </div>
                        )}

                        <button
                          onClick={() => handleImportTemplate(tpl.yaml_path)}
                          disabled={isImporting || alreadyImported}
                          className={`w-full px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                            alreadyImported
                              ? 'bg-gray-800 text-gray-500 cursor-default'
                              : 'bg-red-600 hover:bg-red-500 text-white disabled:bg-gray-700 disabled:text-gray-500'
                          }`}
                        >
                          {isImporting ? 'Importing...' : alreadyImported ? 'Already Imported' : 'Import & Create'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {templates.length === 0 && (
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-12 text-center text-gray-600 text-sm">
              No templates found in hooklets/ directory.
            </div>
          )}
        </div>
      )}
    </div>
  );
}


function ProxyCard({ hooklet, actionLoading, onDeploy, onUndeploy }) {
  const h = hooklet;
  const isRunning = h.status === 'running';
  const statusColor = STATUS_COLORS[h.status] || 'bg-gray-500';

  return (
    <div className={`bg-gray-900 border rounded-lg p-4 space-y-3 ${
      isRunning ? 'border-green-900/50' : 'border-gray-800'
    }`}>
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${statusColor} ${isRunning ? 'animate-pulse' : ''}`} />
            <h3 className="text-sm font-semibold text-gray-200">{h.name}</h3>
          </div>
          {h.description && (
            <p className="text-xs text-gray-500 mt-0.5">{h.description}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {h.port && isRunning && (
            <span className="px-1.5 py-0.5 bg-green-900/50 text-green-400 text-xs rounded font-mono">
              :{h.port}
            </span>
          )}
          <span className={`px-1.5 py-0.5 rounded text-xs ${
            isRunning ? 'bg-green-900/50 text-green-400' : 'bg-gray-800 text-gray-400'
          }`}>
            {h.status}
          </span>
        </div>
      </div>

      {/* Target domains */}
      {h.target_domains && h.target_domains.length > 0 && (
        <div>
          <span className="text-xs text-gray-600">Targets: </span>
          <div className="flex flex-wrap gap-1 mt-1">
            {h.target_domains.map((d) => (
              <span key={d} className="px-1.5 py-0.5 bg-gray-800 text-cyan-400 text-xs rounded font-mono">
                {d}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Stats row */}
      <div className="grid grid-cols-4 gap-2 text-xs">
        <div>
          <span className="text-gray-600">Modules </span>
          <span className="text-gray-400">{(h.modules || []).length}</span>
        </div>
        <div>
          <span className="text-gray-600">Hooked </span>
          <span className={h.sessions_hooked > 0 ? 'text-red-400' : 'text-gray-500'}>{h.sessions_hooked || 0}</span>
        </div>
        <div>
          <span className="text-gray-600">Creds </span>
          <span className={h.creds_captured > 0 ? 'text-red-400 font-medium' : 'text-gray-500'}>{h.creds_captured || 0}</span>
        </div>
        <div>
          <span className="text-gray-600">Tokens </span>
          <span className={h.tokens_captured > 0 ? 'text-purple-400 font-medium' : 'text-gray-500'}>{h.tokens_captured || 0}</span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 pt-1 border-t border-gray-800">
        {isRunning ? (
          <button
            onClick={() => onUndeploy(h.id)}
            disabled={!!actionLoading}
            className="px-3 py-1.5 bg-gray-800 hover:bg-red-900 text-gray-300 hover:text-red-400
                       text-xs rounded-md transition-colors disabled:opacity-50"
          >
            {actionLoading === 'stopping' ? 'Stopping...' : 'Stop'}
          </button>
        ) : (
          <button
            onClick={() => onDeploy(h.id)}
            disabled={!!actionLoading}
            className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white
                       text-xs rounded-md transition-colors disabled:bg-gray-700 disabled:text-gray-500"
          >
            {actionLoading === 'deploying' ? 'Deploying...' : 'Deploy'}
          </button>
        )}
        {h.phishing_domain && (
          <span className="text-xs text-gray-600 font-mono ml-auto">{h.phishing_domain}</span>
        )}
      </div>
    </div>
  );
}
