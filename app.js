(function () {
  'use strict';

  var app = document.getElementById('app');
  var toastNode = document.getElementById('st');
  var me = null;
  var csrfToken = '';
  var requests = [];
  var tab = 'Property requests';
  var authMode = location.hash === '#register' ? 'register' : 'login';
  var propertyDraft = null;
  var showPropertyForm = false;
  var loading = true;
  var apiError = '';
  var propertyFee = 15000;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function formatMoney(value) {
    return 'FCFA ' + Number(value).toLocaleString('en-US');
  }

  function toast(message) {
    toastNode.textContent = message;
    toastNode.style.display = 'block';
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { toastNode.style.display = 'none'; }, 3500);
  }

  async function api(action, method, data) {
    var headers = { 'Accept': 'application/json' };
    var options = { method: method || 'GET', credentials: 'same-origin', headers: headers };
    if (data !== undefined) {
      headers['Content-Type'] = 'application/json';
      headers['X-CSRF-Token'] = csrfToken;
      options.body = JSON.stringify(data);
    }
    var response = await fetch('api.php?action=' + encodeURIComponent(action), options);
    var result;
    try {
      result = await response.json();
    } catch (error) {
      throw new Error('The server returned an invalid response.');
    }
    if (!response.ok) {
      throw new Error(result.error || 'The request could not be completed.');
    }
    if (result.csrfToken) csrfToken = result.csrfToken;
    return result;
  }

  function loginView() {
    var heading = '<div class="login"><h1>Haven<span>Key</span> portal</h1><p class="note"><a href="#top">Back to the website</a></p>';
    if (authMode === 'register') {
      return heading + '<h2>Create a landlord account</h2><p class="note">Register to submit and track a property request.</p>' +
        '<form data-form="register"><label for="rn">Full name</label><input id="rn" name="name" autocomplete="name" maxlength="120" required>' +
        '<label for="rp">Phone</label><input id="rp" name="phone" autocomplete="tel" maxlength="40" required>' +
        '<label for="re">Email</label><input id="re" name="email" type="email" autocomplete="email" maxlength="190" required>' +
        '<label for="ru">Username</label><input id="ru" name="username" pattern="[a-zA-Z0-9]{3,30}" title="3 to 30 letters or numbers" autocomplete="username" required>' +
        '<label for="rw">Password (at least 10 characters)</label><input id="rw" name="password" type="password" minlength="10" autocomplete="new-password" required>' +
        '<button class="btn">Create account</button></form><p class="note sw">Already registered? ' +
        '<button type="button" class="lnk" data-act="mode" data-id="login">Sign in</button></p></div>';
    }
    return heading + '<h2>Sign in</h2><p class="note">Access your HavenKey account and property requests.</p>' +
      '<form data-form="login"><label for="u">Username</label><input id="u" name="username" autocomplete="username" required>' +
      '<label for="p">Password</label><input id="p" name="password" type="password" autocomplete="current-password" required>' +
      '<button class="btn">Sign in</button></form><p class="note sw">New landlord? ' +
      '<button type="button" class="lnk" data-act="mode" data-id="register">Create an account</button></p></div>';
  }

  function profileView() {
    var initials = String(me.name || me.username || 'HK').trim().split(/\s+/).slice(0, 2).map(function (part) {
      return part.charAt(0);
    }).join('').toUpperCase();
    var roleName = me.role === 'admin' ? 'Administrator' : 'Landlord';
    return '<div class="profile-layout"><div class="profile-main">' +
      '<section class="profile-card" aria-label="Profile overview">' +
      '<div class="profile-cover" role="img" aria-label="Home exterior"></div>' +
      '<div class="profile-intro"><div class="profile-avatar" aria-hidden="true">' + escapeHtml(initials) + '</div>' +
      '<div class="profile-identity"><span class="profile-kicker">HAVENKEY PROFILE</span><h3>' + escapeHtml(me.name) + '</h3>' +
      '<p>@' + escapeHtml(me.username) + ' · ' + escapeHtml(roleName) + '</p></div>' +
      '<span class="profile-badge">' + escapeHtml(roleName) + '</span></div>' +
      '<div class="profile-about"><h3>About</h3><p>' + escapeHtml(me.bio || 'Add a short introduction to your profile.') + '</p></div></section>' +
      '<form class="card addf profile-edit" data-form="profile"><div class="profile-form-heading"><div>' +
      '<h2>Edit profile</h2><p class="note">Update the details HavenKey uses to contact you.</p></div></div>' +
      '<div class="grid2"><div><label for="profile-name">Full name</label><input id="profile-name" name="name" maxlength="120" value="' + escapeHtml(me.name) + '" required></div>' +
      '<div><label for="profile-email">Email</label><input id="profile-email" name="email" type="email" maxlength="190" value="' + escapeHtml(me.email) + '" required></div>' +
      '<div><label for="profile-phone">Phone</label><input id="profile-phone" name="phone" maxlength="40" value="' + escapeHtml(me.phone) + '" required></div>' +
      '<div><label for="profile-location">Location</label><input id="profile-location" name="location" maxlength="120" value="' + escapeHtml(me.location) + '"></div></div>' +
      '<label for="profile-bio">About you</label><textarea id="profile-bio" name="bio" rows="4" maxlength="400">' + escapeHtml(me.bio) + '</textarea>' +
      '<button class="btn">Save profile</button></form></div>' +
      '<aside class="profile-side"><section class="profile-contact"><h3>Contact details</h3><dl>' +
      '<dt>Email</dt><dd>' + escapeHtml(me.email) + '</dd><dt>Phone</dt><dd>' + escapeHtml(me.phone) + '</dd>' +
      '<dt>Location</dt><dd>' + escapeHtml(me.location || 'Not provided') + '</dd></dl></section>' +
      '<section class="profile-tip"><span aria-hidden="true">✓</span><h3>Keep your profile current</h3>' +
      '<p>Accurate contact details help the HavenKey team reach you about your property and service requests.</p></section></aside></div>';
  }

  function propertyDetailsForm() {
    var draft = propertyDraft || {};
    return '<h2>Request property management</h2><p class="note">Tell us about your property. The FCFA 15,000 site visit and verification fee must be paid before the request can be sent.</p>' +
      '<form class="card addf" data-form="property-details"><div class="grid2">' +
      '<div><label for="property-name">Property name (optional)</label><input id="property-name" name="propertyName" maxlength="120" value="' + escapeHtml(draft.propertyName) + '"></div>' +
      '<div><label for="property-area">Area in Buea</label><select id="property-area" name="area" required>' +
      ['Molyko', 'Bonduma', 'Great Soppo', 'Mile 16', 'Mile 17', 'Bokwango', 'Other'].map(function (area) {
        return '<option' + (draft.area === area ? ' selected' : '') + '>' + area + '</option>';
      }).join('') + '</select></div>' +
      '<div><label for="property-units">Number of units (optional)</label><input id="property-units" name="units" type="number" min="1" max="10000" value="' + escapeHtml(draft.units) + '"></div></div>' +
      '<label for="property-description">Property description</label><textarea id="property-description" name="description" rows="5" maxlength="3000" required placeholder="Describe the property, its condition, access, and any important details.">' + escapeHtml(draft.description) + '</textarea>' +
      '<label for="property-needs">What do you need help with? (optional)</label><textarea id="property-needs" name="needs" rows="3" maxlength="1000">' + escapeHtml(draft.needs) + '</textarea>' +
      '<button class="btn">Continue to secure payment</button></form>';
  }

  function paymentForm() {
    return '<h2>Pay the site visit fee</h2><div class="card"><h3>' + escapeHtml(propertyDraft.propertyName || 'Property details') + '</h3>' +
      '<p><b>Area:</b> ' + escapeHtml(propertyDraft.area) + '<br><b>Units:</b> ' + escapeHtml(propertyDraft.units || 'Not provided') + '</p>' +
      '<p class="fee-callout">Site visit and verification fee: <b>' + formatMoney(propertyFee) + '</b></p>' +
      '<p class="note">Send the fee to one of HavenKey’s official mobile money numbers. After paying, enter the transaction reference below. An administrator will verify the payment before you can send your property request.</p>' +
      '<form class="card addf" data-form="property-payment"><label for="payment-method">Payment method</label>' +
      '<select id="payment-method" name="paymentMethod" required><option value="MTN Mobile Money">MTN MoMo</option><option value="Orange Money">Orange Money</option></select>' +
      '<p class="fee-callout">Send exactly ' + formatMoney(propertyFee) + ' to <strong id="payment-destination">675014338</strong></p>' +
      '<label for="payment-reference">Transaction reference</label><input id="payment-reference" name="paymentReference" maxlength="120" autocomplete="off" required>' +
      '<label class="ck"><input type="checkbox" name="paid" required> I have sent the payment to the number shown above.</label>' +
      '<button class="btn">Confirm payment</button> <button type="button" class="btn line" data-act="edit-property">Edit property details</button></form></div>';
  }

  function requestStatus(request) {
    if (request.status === 'submitted') return 'Request sent to HavenKey';
    if (request.payment_status === 'verified') return 'Payment verified — ready to send';
    return 'Payment reference awaiting verification';
  }

  function landlordRequestsView() {
    var content = '<h2>My property requests</h2>';
    if (requests.length) {
      content += '<div class="grid">' + requests.map(function (request) {
        var action = request.status === 'verified'
          ? '<button class="btn" data-act="submit-property" data-id="' + Number(request.id) + '">Send property request</button>'
          : '';
        return '<article class="card"><h3>' + escapeHtml(request.property_name || 'Property') + '</h3>' +
          '<p><b>Area:</b> ' + escapeHtml(request.area) + ' · <b>Units:</b> ' + escapeHtml(request.units || 'Not provided') + '</p>' +
          '<p>' + escapeHtml(request.description) + '</p><p class="ok">' + escapeHtml(requestStatus(request)) + '</p>' +
          '<p class="note">Fee: ' + formatMoney(request.fee_cfa) + ' · ' + escapeHtml(request.payment_method) +
          ' · Reference: ' + escapeHtml(request.payment_reference) + '</p>' + action + '</article>';
      }).join('') + '</div>';
    } else {
      content += '<p class="note">No property requests have been submitted yet.</p>';
    }
    if (propertyDraft) {
      content += paymentForm();
    } else if (showPropertyForm) {
      content += propertyDetailsForm();
    } else {
      content += '<p class="row"><button class="btn" data-act="new-property">Add a property</button></p>';
    }
    return content;
  }

  function adminRequestsView() {
    return '<h2>Property requests and payment verification</h2>' +
      (requests.map(function (request) {
        var action = request.payment_status === 'pending'
          ? '<button class="btn sm" data-act="verify-payment" data-id="' + Number(request.id) + '">Confirm payment received</button>'
          : '';
        return '<article class="card cb"><h3>' + escapeHtml(request.property_name || 'Property') + ' · ' + escapeHtml(request.owner_name) + '</h3>' +
          '<p class="note">' + escapeHtml(request.username) + ' · ' + escapeHtml(request.created_at) + ' · ' + escapeHtml(requestStatus(request)) + '</p>' +
          '<dl><dt>Area</dt><dd>' + escapeHtml(request.area) + '</dd><dt>Units</dt><dd>' + escapeHtml(request.units || 'Not provided') + '</dd>' +
          '<dt>Description</dt><dd>' + escapeHtml(request.description) + '</dd><dt>Needs</dt><dd>' + escapeHtml(request.needs || 'Not provided') + '</dd>' +
          '<dt>Fee</dt><dd>' + formatMoney(request.fee_cfa) + '</dd><dt>Method</dt><dd>' + escapeHtml(request.payment_method) + '</dd>' +
          '<dt>Reference</dt><dd>' + escapeHtml(request.payment_reference) + '</dd></dl>' + action + '</article>';
      }).join('') || '<p class="note">No property requests have been submitted.</p>');
  }

  function render() {
    if (loading) {
      app.innerHTML = '<div class="login"><h1>Haven<span>Key</span> portal</h1><p class="note">Connecting to your account…</p></div>';
      return;
    }
    if (apiError && !me) {
      app.innerHTML = '<div class="login"><h1>Haven<span>Key</span> portal</h1><p class="note">' + escapeHtml(apiError) + '</p><p><a href="#top">Back to the website</a></p></div>';
      return;
    }
    if (!me) {
      app.innerHTML = loginView();
      return;
    }

    var tabs = me.role === 'admin' ? ['Requests', 'Profile'] : ['Property requests', 'Profile'];
    if (tabs.indexOf(tab) === -1) tab = tabs[0];
    var view = tab === 'Profile' ? profileView() : (me.role === 'admin' ? adminRequestsView() : landlordRequestsView());
    app.innerHTML = '<header><span class="logo">Haven<span>Key</span></span><div><a href="#top">Website</a>' +
      '<span>' + escapeHtml(me.name) + ' (' + escapeHtml(me.role) + ')</span><button class="btn sm line" data-act="out">Sign out</button></div></header>' +
      '<nav aria-label="Portal sections">' + tabs.map(function (name) {
        return '<button data-act="tab" data-id="' + escapeHtml(name) + '"' +
          (name === tab ? ' class="on" aria-current="page"' : '') + '>' + escapeHtml(name) + '</button>';
      }).join('') + '</nav><main>' + view + '</main>';
  }

  async function refreshRequests() {
    var result = await api('requests', 'GET');
    requests = result.requests;
  }

  document.addEventListener('click', async function (event) {
    var button = event.target.closest('[data-act]');
    if (!button) return;
    var action = button.dataset.act;
    try {
      if (action === 'mode') {
        authMode = button.dataset.id;
        render();
      } else if (action === 'tab') {
        tab = button.dataset.id;
        propertyDraft = null;
        showPropertyForm = false;
        render();
      } else if (action === 'new-property') {
        showPropertyForm = true;
        render();
      } else if (action === 'edit-property') {
        propertyDraft = null;
        showPropertyForm = true;
        render();
      } else if (action === 'out') {
        await api('logout', 'POST', {});
        me = null;
        requests = [];
        csrfToken = '';
        authMode = 'login';
        tab = 'Property requests';
        await loadSession();
      } else if (action === 'verify-payment') {
        await api('verify-request', 'POST', { id: Number(button.dataset.id) });
        await refreshRequests();
        render();
        toast('Payment verified. The landlord can now send the property request.');
      } else if (action === 'submit-property') {
        await api('submit-request', 'POST', { id: Number(button.dataset.id) });
        await refreshRequests();
        render();
        toast('Property request sent to HavenKey for review.');
      }
    } catch (error) {
      toast(error.message);
    }
  });

  document.addEventListener('change', function (event) {
    if (event.target.id !== 'payment-method') return;
    var destination = document.getElementById('payment-destination');
    if (destination) {
      destination.textContent = event.target.value === 'Orange Money' ? '698501831' : '675014338';
    }
  });

  document.addEventListener('submit', async function (event) {
    var form = event.target;
    var kind = form.dataset.form;
    if (!kind) return;
    event.preventDefault();
    try {
      if (kind === 'login' || kind === 'register') {
        var credentials = {
          username: form.elements.username.value.trim().toLowerCase(),
          password: form.elements.password.value
        };
        var action = kind;
        if (kind === 'register') {
          credentials.name = form.elements.name.value.trim();
          credentials.email = form.elements.email.value.trim();
          credentials.phone = form.elements.phone.value.trim();
        }
        var result = await api(action, 'POST', credentials);
        me = result.user;
        tab = me.role === 'admin' ? 'Requests' : 'Property requests';
        await refreshRequests();
        render();
        toast(kind === 'register' ? 'Account created. You can now submit a property request.' : 'Signed in.');
      } else if (kind === 'property-details') {
        propertyDraft = {
          propertyName: form.elements.propertyName.value.trim(),
          area: form.elements.area.value,
          units: form.elements.units.value.trim(),
          description: form.elements.description.value.trim(),
          needs: form.elements.needs.value.trim()
        };
        showPropertyForm = false;
        render();
      } else if (kind === 'property-payment') {
        if (!form.elements.paid.checked) {
          toast('Confirm that you have sent the fee to the displayed number.');
          return;
        }
        await api('requests', 'POST', {
          propertyName: propertyDraft.propertyName,
          area: propertyDraft.area,
          units: propertyDraft.units,
          description: propertyDraft.description,
          needs: propertyDraft.needs,
          paymentMethod: form.elements.paymentMethod.value,
          paymentReference: form.elements.paymentReference.value.trim()
        });
        propertyDraft = null;
        showPropertyForm = false;
        await refreshRequests();
        render();
        toast('Payment reference submitted for administrator verification.');
      } else if (kind === 'profile') {
        var profile = {};
        ['name', 'email', 'phone', 'location', 'bio'].forEach(function (field) {
          profile[field] = form.elements[field].value.trim();
        });
        var updated = await api('profile', 'PATCH', profile);
        me = updated.user;
        render();
        toast('Profile updated.');
      }
    } catch (error) {
      toast(error.message);
    }
  });

  async function loadSession() {
    loading = true;
    apiError = '';
    render();
    try {
      var result = await api('session', 'GET');
      csrfToken = result.csrfToken;
      me = result.authenticated ? result.user : null;
      if (me) {
        await refreshRequests();
        tab = me.role === 'admin' ? 'Requests' : 'Property requests';
      }
    } catch (error) {
      me = null;
      apiError = 'Unable to connect to the HavenKey server. Open the site through the PHP development server and check the setup instructions.';
    }
    loading = false;
    render();
  }

  window.addEventListener('hashchange', function () {
    if (!me) {
      authMode = location.hash === '#register' ? 'register' : 'login';
      render();
    }
  });

  loadSession();
})();
