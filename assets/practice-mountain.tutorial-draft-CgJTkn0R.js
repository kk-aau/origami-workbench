var e=`{
  "format": "zhezhi-tutorial-draft",
  "version": 2,
  "draft": {
    "id": "18c40230-1d44-4379-8c37-23e55e9dee29",
    "title": "03 从右上向左下画山折线",
    "steps": [
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "id": "14566e9e-8819-4bb2-bc21-1ae2bf29427c",
        "name": "选择峰线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "4a146a2b-962e-43ce-9685-b7bb6c1075ce",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "991d4c1c-133c-461f-8a7c-808c64952f86"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "40c6bdd1-5cc0-4799-88d3-62e3b19fa08b",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "991d4c1c-133c-461f-8a7c-808c64952f86"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "7706c3ba-1030-42f4-a399-ae8d5a32a2c0",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "选择峰线",
              "body": "先点击高亮的峰线，设置这次画线的山谷类型。稍后完成检测会核对实际线型、起点和终点。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ce218d8e-c3f6-4c10-b87d-233082bf1d9a",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "991d4c1c-133c-461f-8a7c-808c64952f86"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击指定目标",
              "successText": "目标已命中"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "efa993db-be9e-4fe4-9c2b-339ae5e986aa",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "ce218d8e-c3f6-4c10-b87d-233082bf1d9a",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "ce218d8e-c3f6-4c10-b87d-233082bf1d9a"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "id": "ce39e878-c4f9-42e0-8d9f-79cfea148c0f",
        "name": "选择线段工具",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "efc60f7f-ae8b-4131-8282-950533912d8b",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "e73b8f59-f060-4c4e-8883-2015d1da6e72"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "25607876-37e1-4354-819f-04b85d499d7f",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "e73b8f59-f060-4c4e-8883-2015d1da6e72"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "79ffcd3e-5ada-4167-af7d-cbc55dd8661e",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "选择线段工具",
              "body": "点击「线段」，使用两点方式画直线。先选类型和工具，再去主图落点。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "6926e712-d1b7-49e8-be78-c55f193a8db9",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "e73b8f59-f060-4c4e-8883-2015d1da6e72"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击指定目标",
              "successText": "目标已命中"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "fae00c57-8c91-480e-949e-fe866c13b36f",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "6926e712-d1b7-49e8-be78-c55f193a8db9",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "6926e712-d1b7-49e8-be78-c55f193a8db9"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-main",
        "id": "71375ef0-1187-45aa-baa0-588f815c56b4",
        "name": "在右上角起笔",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "5c23cad3-2ad0-417f-96e8-6b3faa154261",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "071ecdb9-bc8e-4460-bb99-a35672b24137"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4104075c-dab3-44de-8067-4bb2603d08af",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "071ecdb9-bc8e-4460-bb99-a35672b24137"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "fdf77197-5ab2-4977-951e-a842e1e68866",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "在右上角起笔",
              "body": "在纸张右上角单击一次。鼠标引导指向真实纸角，缩放时也会跟随。点错位置可在主图右击取消后重试。",
              "layout": "bubble",
              "side": "right",
              "offset": 10,
              "maxWidth": 300,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "7f5945c2-e13c-4613-a31b-dd1cb8a03e46",
            "label": "折序线段起笔检测",
            "enabled": true,
            "type": "core.diagramLineStart",
            "version": 1,
            "targetIds": [
              "071ecdb9-bc8e-4460-bb99-a35672b24137"
            ],
            "config": {
              "tolerance": 1,
              "errorText": "请使用线段工具在指定顶点起笔；起笔位置有误可右击取消。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1925e0cf-c8e4-464a-b0a4-79e300b0b8aa",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "7f5945c2-e13c-4613-a31b-dd1cb8a03e46",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "7f5945c2-e13c-4613-a31b-dd1cb8a03e46"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-main",
        "id": "d87a0acc-13b8-4cc4-ae67-9b4f0f17bd61",
        "name": "在左下角完成绘线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "9c3c230d-7d92-4275-abe4-5d5a501a33db",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "071ecdb9-bc8e-4460-bb99-a35672b24137",
              "6f98dd26-af49-49c8-9f91-e2e2a1a065ac"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4e316271-3c48-4b22-ac96-2e67359d380d",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "071ecdb9-bc8e-4460-bb99-a35672b24137",
              "6f98dd26-af49-49c8-9f91-e2e2a1a065ac"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4f146a2b-1106-414b-a797-93967a5fb6bd",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "在左下角完成绘线",
              "body": "移动到左下角并单击，完成这条对角山折线。检测会核对画入本步的真实结果。画错时按 Ctrl+Z 撤销，再从右上角开始。",
              "layout": "bubble",
              "side": "right",
              "offset": 10,
              "maxWidth": 300,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "b2121cc2-c71c-41e7-a929-3111e99b049e",
            "label": "折序画线结果检测",
            "enabled": true,
            "type": "core.diagramLine",
            "version": 1,
            "targetIds": [
              "071ecdb9-bc8e-4460-bb99-a35672b24137",
              "6f98dd26-af49-49c8-9f91-e2e2a1a065ac"
            ],
            "config": {
              "tolerance": 1,
              "errorText": "请按指定方向和线型画完两角之间的直线，画错可撤销重画",
              "style": "mountain"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "20d58b01-35bf-4ec1-aec8-2e24fad64119",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "b2121cc2-c71c-41e7-a929-3111e99b049e",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "b2121cc2-c71c-41e7-a929-3111e99b049e"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-main",
        "id": "ff1649bc-8c10-446c-9266-24771232bc45",
        "name": "查看绘线结果",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "72b737d1-31db-40e4-89e6-ac2492938087",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "071ecdb9-bc8e-4460-bb99-a35672b24137",
              "6f98dd26-af49-49c8-9f91-e2e2a1a065ac"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "fac02463-f7f3-46af-9eed-89f17c20472e",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "071ecdb9-bc8e-4460-bb99-a35672b24137",
              "6f98dd26-af49-49c8-9f91-e2e2a1a065ac"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "8011a080-51e4-4a69-af63-fb8e7aca2e67",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "查看绘线结果",
              "body": "指定的对角折线已实际画入练习步骤。两角确定位置，峰线或谷线决定折叠类型。点「确认并继续」结束。",
              "layout": "bubble",
              "side": "right",
              "offset": 10,
              "maxWidth": 300,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "manual"
        }
      }
    ],
    "targets": [
      {
        "id": "991d4c1c-133c-461f-8a7c-808c64952f86",
        "kind": "ui",
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "phase": "main",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.lineType.mountain",
          "role": "control"
        }
      },
      {
        "id": "e73b8f59-f060-4c4e-8883-2015d1da6e72",
        "kind": "ui",
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "phase": "main",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.tool.line",
          "role": "control"
        }
      },
      {
        "id": "071ecdb9-bc8e-4460-bb99-a35672b24137",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "businessStepId": "cc9376f4-186e-44fc-acbe-c91948f59bdb",
        "stateId": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "phase": "main",
        "viewportId": "diagram-main",
        "workspaceId": "diagram",
        "kind": "point",
        "locator": {
          "position": "100000000,0",
          "sourceIds": [
            "03236f80-4781-4186-b6df-ce25795dd4d9",
            "d51d9b05-1cb3-47d0-9bc1-e7a406adc406"
          ]
        }
      },
      {
        "id": "6f98dd26-af49-49c8-9f91-e2e2a1a065ac",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "businessStepId": "cc9376f4-186e-44fc-acbe-c91948f59bdb",
        "stateId": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "phase": "main",
        "viewportId": "diagram-main",
        "workspaceId": "diagram",
        "kind": "point",
        "locator": {
          "position": "0,100000000",
          "sourceIds": [
            "07b01110-d799-4685-90a5-74ba1920c37f",
            "97f799d5-b762-4919-b36f-fd3cdf2e6967"
          ]
        }
      }
    ],
    "names": {
      "991d4c1c-133c-461f-8a7c-808c64952f86": "峰线",
      "e73b8f59-f060-4c4e-8883-2015d1da6e72": "线段工具",
      "071ecdb9-bc8e-4460-bb99-a35672b24137": "右上角",
      "6f98dd26-af49-49c8-9f91-e2e2a1a065ac": "左下角"
    },
    "workspaceDependencies": []
  },
  "presentation": {
    "version": 1,
    "main": {
      "nodes": {}
    },
    "steps": {}
  }
}`;export{e as default};