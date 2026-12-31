"""Check Android host alerts on the disposable emulator without granting permissions."""
import re
import subprocess
import sys
from xml.etree import ElementTree

def dialog_action(root):
    nodes = list(root.iter('node'))
    if not nodes:
        return
    labels = [node.get('text', '') or node.get('content-desc', '') for node in nodes]
    text = ' | '.join(filter(bool, labels))
    print('Foreground', nodes[0].get('package'), text[:500])
    if nodes[0].get('package') != 'android':
        return
    if re.search(r'Viya.*(isn.t responding|has stopped|keeps stopping)', text, re.I):
        raise RuntimeError('Viya failed on startup')
    if re.search(r'isn.t responding', text, re.I):
        for node, label in zip(nodes, labels):
            if label.strip().lower() == 'wait':
                x1, y1, x2, y2 = map(int, re.findall(r'\d+', node.get('bounds')))
                return ['tap', str((x1+x2)//2), str((y1+y2)//2)]
    if any(node.get('resource-id') == 'android:id/parentPanel' for node in nodes):
        return ['keyevent', 'KEYCODE_BACK']

if __name__ == '__main__':
    try:
        root = ElementTree.parse(sys.argv[1]).getroot()
    except ElementTree.ParseError:
        sys.exit(75)  # Incomplete accessibility tree. Request a fresh snapshot.
    action = dialog_action(root)
    if action:
        subprocess.run(['adb', 'shell', 'input', *action], check=True)
