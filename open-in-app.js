// Open a ready workspace straight in ModbusManager Pro (modbusmanager:// link, ModbusManager Pro 1.9.9 or newer).
// Written by tools/web-research/open-in-app.js — edit it there.
(function () {
  var FILES = ["SDM630_workspace.json","SDM120_workspace.json","SchneiderPM5000_workspace.json","SchneiderPM3200_workspace.json","Chint_DTSU666.json","Eastron_SDM230_SDM72.json","CarloGavazzi_EM340.json","Janitza_UMG96PA.json","Socomec_DIRIS_A40.json","Siemens_PAC3200_workspace.json","Schneider_iEM3000.json","ABB_ACS550_monitor.json","ABB_ACS580_monitor_workspace.json","ABB_ACS880_monitor_workspace.json","ABB_ACH580_Modbus_monitor.json","Danfoss_FC102_monitor.json","Schneider_ATV320_monitor.json","Siemens_G120_monitor.json","Yaskawa_V1000_workspace.json","Huawei_SUN2000.json","SmartLogger_24inv.json","Sungrow_SG.json","SunSpec_Inverter.json","SolarEdge_Inverter.json","Fronius_GEN24.json","KOSTAL_PLENTICORE.json","SMA_Sunny_Tripower.json","Deye_Hybrid_1P.json","Victron_CerboGX.json","GoodWe_ET_Hybrid.json","Solis_Inverter.json","Lufft_WS501.json","Alfen_Eve.json","KEBA_KeContact_P30.json","NIBE_S1255.json","CoolMasterNet_VRF.json","Daikin_EKMBDXB_VRV.json","Komfovent_C6_AHU.json","Grundfos_MAGNA3_CIM.json","Carel_pCO_Chiller.json","Danfoss_AKCC350.json","Danfoss_ERC214.json","ebmpapst_16fans_workspace.json","Siemens_S7_PUT_GET.json","Omron_E5CC.json","DeepSea_DSE7320.json","DeepSea_DSE8610.json","Woodward_easYgen3000.json","Huawei_SUN2000_HomeAssistant.json","SDM630_MQTT_HomeAssistant.json","SmartGen_HGM6100N.json","TUF-2000_Flow_Meter.json","EH_Promag_400.json","Siemens_SITRANS_FST030.json","Kamstrup_MULTICAL.json","KROHNE_IFC_300.json","Belimo_Energy_Valve.json","ebm-papst_EC_fan.json","ABB_B23_B24.json","Shelly_Pro_3EM.json","Delta_VFD_MS300_monitor.json","PowerFlex_525_monitor.json"];
  var done = {};
  [].forEach.call(document.querySelectorAll('a[download][href$=".json"]'), function (a) {
    var file = (a.getAttribute('href') || '').replace(/^.*\//, '');
    if (FILES.indexOf(file) < 0 || done[file]) return;
    done[file] = 1;
    var b = document.createElement('a');
    b.href = 'modbusmanager://open?ws=' + encodeURIComponent(file);
    b.className = a.className;
    b.setAttribute('data-open-ws', file);
    b.textContent = '\u25B6 Open in ModbusManager Pro';
    b.title = 'Opens this workspace in ModbusManager Pro 1.9.9 or newer on this PC (asks before replacing yours)';
    if (!a.className) b.style.marginRight = '0.8rem';
    // an inline button wraps over its neighbour on a phone (2026-12-22)
    else if (getComputedStyle(a).display === 'inline') [a, b].forEach(function (x) { x.style.display = 'inline-block'; x.style.margin = '0.25rem 0.15rem'; });
    b.addEventListener('click', function () {
      // An older version, or none, does not know the link: nothing opens, or
      // Windows offers to look for an app (which takes the focus, so the focus
      // tells nothing). Unless the page went away, say what the button needs.
      setTimeout(function () {
        if (document.hidden || document.getElementById('oia-note-' + file)) return;
        var n = document.createElement('div');
        n.id = 'oia-note-' + file;
        n.style.cssText = 'font-size:0.9rem;line-height:1.5;margin:0.8rem 0;padding:0.8rem 1rem;border:2px solid #F2A900;background:rgba(242,169,0,0.12);border-radius:3px;color:inherit';
        // the page's own download button for this app: its link (and version) is the current release
        var dl = document.querySelector('a.btn-primary[data-dl*="Pro.Setup"]') || document.querySelector('a[data-dl*="Pro.Setup"]');
        var url = dl ? dl.getAttribute('data-dl') : '';
        var now = (url.match(/(\d+(?:\.\d+)+)\.exe$/) || [])[1] || '';
        var p = document.createElement('div');
        p.innerHTML = 'Nothing opened? This button needs <b>ModbusManager Pro 1.9.9 or newer</b> on this PC. With an older version, or none, download the new version &mdash; it installs over the old one and keeps your licence:';
        n.appendChild(p);
        var d = document.createElement('a');
        if (url) { d.href = '#download'; d.setAttribute('data-dl', url); } else d.href = '/#download';
        d.className = (dl && dl.className) || b.className;
        d.style.display = 'inline-block'; d.style.margin = '0.6rem 0 0.4rem';
        d.textContent = '\u2B07 Download ModbusManager Pro' + (now ? ' ' + now : '');
        d.addEventListener('click', function () { try { if (typeof gtag === 'function') gtag('event', 'trial_download', { event_category: 'Download', event_label: 'ModbusManager-OpenInApp-Fallback', value: 1 }); } catch (e) {} });
        n.appendChild(d);
        var o = document.createElement('div');
        o.style.cssText = 'font-size:0.8rem;opacity:0.8';
        o.innerHTML = 'Or download the .json file below and open it with <i>Open workspace</i> &mdash; <a href="/workspace.html" style="color:inherit">how workspaces work</a>.';
        n.appendChild(o);
        b.parentNode.insertBefore(n, b.nextSibling && b.nextSibling.nextSibling ? b.nextSibling.nextSibling : null);
      }, 1500);
    });
    a.parentNode.insertBefore(b, a);
    if (a.className) a.parentNode.insertBefore(document.createTextNode(' '), a);
    // under the buttons, once per button row: what a workspace is and how to use it (work list 3.46)
    var row = a.parentNode;
    if (row && row.parentNode && !row.getAttribute('data-ws-help')) {
      row.setAttribute('data-ws-help', '1');
      var h = document.createElement('div');
      h.style.cssText = 'margin:0.7rem 0 0;font-size:0.85rem;line-height:1.5;text-align:' + (getComputedStyle(row).textAlign === 'center' ? 'center' : 'left');
      h.innerHTML = '<a href="/workspace.html" style="color:inherit">What is a workspace? How to open it and connect your device &rarr;</a>';
      row.parentNode.insertBefore(h, row.nextSibling);
    }
  });
})();
