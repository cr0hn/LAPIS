/**
 * LAPIS Web Converter - UI Application
 *
 * Handles drag-drop, file reading, paste support, conversion triggering,
 * output rendering with syntax highlighting, copy/download actions.
 */

(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Safe DOM helper for setting generated HTML content
  // Note: all HTML content here is generated internally by our own highlighter,
  // never from raw user input. The highlighter escapes all user-derived text.
  // ---------------------------------------------------------------------------
  function setHTML(element, htmlContent) {
    while (element.firstChild) {
      element.removeChild(element.firstChild);
    }
    var wrapper = document.createElement('div');
    wrapper.insertAdjacentHTML('afterbegin', htmlContent);
    while (wrapper.firstChild) {
      element.appendChild(wrapper.firstChild);
    }
  }

  // ---------------------------------------------------------------------------
  // DOM references
  // ---------------------------------------------------------------------------

  var dropZone = document.getElementById('dropZone');
  var fileInput = document.getElementById('fileInput');
  var btnBrowse = document.getElementById('btnBrowse');
  var btnPaste = document.getElementById('btnPaste');
  var pasteArea = document.getElementById('pasteArea');
  var pasteInput = document.getElementById('pasteInput');
  var btnConvertPaste = document.getElementById('btnConvertPaste');
  var btnCancelPaste = document.getElementById('btnCancelPaste');
  var errorDisplay = document.getElementById('errorDisplay');
  var errorMessage = document.getElementById('errorMessage');
  var btnDismissError = document.getElementById('btnDismissError');
  var inputInfo = document.getElementById('inputInfo');
  var inputFileName = document.getElementById('inputFileName');
  var btnClear = document.getElementById('btnClear');
  var outputSection = document.getElementById('outputSection');
  var tokenEstimate = document.getElementById('tokenEstimate');
  var reductionStat = document.getElementById('reductionStat');
  var btnCopy = document.getElementById('btnCopy');
  var btnDownload = document.getElementById('btnDownload');
  var lineNumbers = document.getElementById('lineNumbers');
  var codeOutput = document.getElementById('codeOutput');

  // State
  var currentLapisText = '';
  var currentFileName = '';
  var copyBtnOriginalHTML = btnCopy.cloneNode(true).childNodes;

  // ---------------------------------------------------------------------------
  // Drag & Drop
  // ---------------------------------------------------------------------------

  dropZone.addEventListener('dragover', function (e) {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.add('drag-over');
  });

  dropZone.addEventListener('dragleave', function (e) {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.remove('drag-over');
  });

  dropZone.addEventListener('drop', function (e) {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.remove('drag-over');

    var files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFile(files[0]);
    }
  });

  dropZone.addEventListener('click', function (e) {
    if (e.target.tagName !== 'BUTTON') {
      fileInput.click();
    }
  });

  // ---------------------------------------------------------------------------
  // File input
  // ---------------------------------------------------------------------------

  btnBrowse.addEventListener('click', function (e) {
    e.stopPropagation();
    fileInput.click();
  });

  fileInput.addEventListener('change', function () {
    if (fileInput.files.length > 0) {
      handleFile(fileInput.files[0]);
      fileInput.value = '';
    }
  });

  // ---------------------------------------------------------------------------
  // Paste
  // ---------------------------------------------------------------------------

  btnPaste.addEventListener('click', function (e) {
    e.stopPropagation();
    pasteArea.classList.remove('hidden');
    pasteInput.focus();
  });

  btnCancelPaste.addEventListener('click', function () {
    pasteArea.classList.add('hidden');
    pasteInput.value = '';
  });

  btnConvertPaste.addEventListener('click', function () {
    var text = pasteInput.value.trim();
    if (!text) {
      showError('Please paste an OpenAPI specification.');
      return;
    }
    processText(text, 'pasted-spec');
    pasteArea.classList.add('hidden');
    pasteInput.value = '';
  });

  // ---------------------------------------------------------------------------
  // Error handling
  // ---------------------------------------------------------------------------

  btnDismissError.addEventListener('click', function () {
    errorDisplay.classList.add('hidden');
  });

  function showError(msg) {
    errorMessage.textContent = msg;
    errorDisplay.classList.remove('hidden');
    outputSection.classList.add('hidden');
  }

  function hideError() {
    errorDisplay.classList.add('hidden');
  }

  // ---------------------------------------------------------------------------
  // Clear
  // ---------------------------------------------------------------------------

  btnClear.addEventListener('click', function () {
    currentLapisText = '';
    currentFileName = '';
    inputInfo.classList.add('hidden');
    outputSection.classList.add('hidden');
    hideError();
  });

  // ---------------------------------------------------------------------------
  // Copy & Download
  // ---------------------------------------------------------------------------

  btnCopy.addEventListener('click', function () {
    if (!currentLapisText) return;
    navigator.clipboard.writeText(currentLapisText).then(function () {
      btnCopy.classList.add('btn-copied');
      btnCopy.textContent = 'Copied!';
      setTimeout(function () {
        btnCopy.classList.remove('btn-copied');
        btnCopy.textContent = '';
        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('width', '14');
        svg.setAttribute('height', '14');
        var rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('x', '9');
        rect.setAttribute('y', '9');
        rect.setAttribute('width', '13');
        rect.setAttribute('height', '13');
        rect.setAttribute('rx', '2');
        rect.setAttribute('ry', '2');
        var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1');
        svg.appendChild(rect);
        svg.appendChild(path);
        btnCopy.appendChild(svg);
        btnCopy.appendChild(document.createTextNode(' Copy'));
      }, 1500);
    });
  });

  btnDownload.addEventListener('click', function () {
    if (!currentLapisText) return;
    var baseName = currentFileName
      ? currentFileName.replace(/\.(json|ya?ml)$/i, '')
      : 'api';
    var blob = new Blob([currentLapisText], { type: 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = baseName + '.lapis';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  // ---------------------------------------------------------------------------
  // File processing
  // ---------------------------------------------------------------------------

  function handleFile(file) {
    var validExtensions = ['.json', '.yaml', '.yml'];
    var ext = '.' + file.name.split('.').pop().toLowerCase();
    if (validExtensions.indexOf(ext) === -1) {
      showError('Unsupported file type "' + ext + '". Please use .json, .yaml, or .yml files.');
      return;
    }

    var reader = new FileReader();
    reader.onload = function (e) {
      processText(e.target.result, file.name);
    };
    reader.onerror = function () {
      showError('Failed to read the file. Please try again.');
    };
    reader.readAsText(file);
  }

  function processText(text, fileName) {
    hideError();

    var spec;
    try {
      spec = parseSpec(text);
    } catch (err) {
      showError('Failed to parse input: ' + err.message);
      return;
    }

    try {
      currentLapisText = convertOpenApiToLapis(spec);
    } catch (err) {
      showError('Conversion failed: ' + err.message);
      return;
    }

    currentFileName = fileName;
    displayResult(currentLapisText, text);
  }

  function parseSpec(text) {
    var trimmed = text.trim();

    // Try JSON first
    if (trimmed.startsWith('{')) {
      return JSON.parse(trimmed);
    }

    // Try YAML via js-yaml CDN
    if (typeof jsyaml !== 'undefined') {
      return jsyaml.load(trimmed);
    }

    // Fallback: try JSON anyway
    try {
      return JSON.parse(trimmed);
    } catch (e) {
      throw new Error('YAML parsing requires js-yaml library. Please ensure it is loaded, or use a JSON file instead.');
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  function displayResult(lapisText, originalText) {
    // Render highlighted code
    var highlighted = highlightLapis(lapisText);
    setHTML(codeOutput, highlighted);

    // Render line numbers
    var lines = lapisText.split('\n');
    var fragment = document.createDocumentFragment();
    for (var i = 1; i <= lines.length; i++) {
      var numSpan = document.createElement('span');
      numSpan.textContent = i;
      fragment.appendChild(numSpan);
    }
    while (lineNumbers.firstChild) {
      lineNumbers.removeChild(lineNumbers.firstChild);
    }
    lineNumbers.appendChild(fragment);

    // Stats
    var lapisTokens = estimateTokens(lapisText);
    var originalTokens = estimateTokens(originalText);
    tokenEstimate.textContent = '~' + lapisTokens.toLocaleString() + ' tokens';

    if (originalTokens > 0) {
      var reduction = Math.round((1 - lapisTokens / originalTokens) * 100);
      if (reduction > 0) {
        reductionStat.textContent = '-' + reduction + '% vs input';
        reductionStat.classList.remove('hidden');
      } else {
        reductionStat.textContent = '';
      }
    }

    // Show info & output
    inputFileName.textContent = currentFileName || 'Converted successfully';
    inputInfo.classList.remove('hidden');
    outputSection.classList.remove('hidden');

    outputSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

})();
