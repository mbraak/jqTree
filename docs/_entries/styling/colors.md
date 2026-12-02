---
title: Colors
name: styling-colors
---

The colors are css custom properties. Override them on `:root`, or on an element around the tree to change only that tree. The defaults are defined with `:where(:root)`, which has no specificity, so any rule that sets them wins.

| Property | Default | Used for |
| --- | --- | --- |
| `--jqtree-title-color` | `#1c4257` | The title of a node |
| `--jqtree-selected-color` | `--jqtree-title-color` | The title of a selected node |
| `--jqtree-selected-background` | `linear-gradient(#bee0f5, #89afca)` | The background of a selected node |
| `--jqtree-selected-text-shadow` | `0 1px 0 rgba(255, 255, 255, 0.7)` | The text shadow of a selected node |
| `--jqtree-toggler-color` | `#333` | The open and close toggler |
| `--jqtree-toggler-hover-color` | `#000` | The toggler when the mouse is over it |
| `--jqtree-line-color` | `#d5dbe1` | The vertical lines from a folder to its children |
| `--jqtree-drop-hint-color` | `#00f` | The hints that show where a dragged node will be dropped |
| `--jqtree-dragging-color` | `#fff` | The text of the node that is dragged |
| `--jqtree-dragging-background` | `#000` | The background of the node that is dragged |

For example, a dark theme:

{% highlight css %}
@media (prefers-color-scheme: dark) {
    :root {
        --jqtree-title-color: #d6e4ee;
        --jqtree-selected-color: #fff;
        --jqtree-selected-background: #2f5f80;
        --jqtree-selected-text-shadow: none;
        --jqtree-toggler-color: #b0b8c0;
        --jqtree-toggler-hover-color: #fff;
        --jqtree-line-color: #3a4450;
        --jqtree-drop-hint-color: #7aa7ff;
    }
}
{% endhighlight %}

Change the colors of one tree:

{% highlight css %}
#tree1 {
    --jqtree-title-color: #333;
}
{% endhighlight %}
