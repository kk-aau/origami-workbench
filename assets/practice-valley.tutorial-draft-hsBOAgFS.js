var e=`{
  "format": "zhezhi-tutorial-draft",
  "version": 2,
  "draft": {
    "id": "1aefe3f0-79d4-4b67-8cec-caa384937f27",
    "title": "02 从左上向右下画谷折线",
    "steps": [
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "id": "60ab06f8-deb4-415d-8e4f-f6aa9588c9b7",
        "name": "选择谷线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "f83c2eb5-6465-4398-a9ec-2d16a819f3b6",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "fa047edb-355b-4dc9-8813-7d9670505617"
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
            "id": "a0b92b26-12a4-44a3-99fe-25cee425288c",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "fa047edb-355b-4dc9-8813-7d9670505617"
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
            "id": "8d11ae87-8d37-4630-9089-eab4e9879147",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "选择谷线",
              "body": "先点击高亮的谷线，设置这次画线的山谷类型。稍后完成检测会核对实际线型、起点和终点。",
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
            "id": "4d12e383-6586-4767-b9c1-37fe4eff22a1",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "fa047edb-355b-4dc9-8813-7d9670505617"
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
            "id": "c687374f-e4f8-4d6e-891e-efce74afb9f1",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "4d12e383-6586-4767-b9c1-37fe4eff22a1",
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
            "moduleId": "4d12e383-6586-4767-b9c1-37fe4eff22a1"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "id": "ba29142f-4ae6-4701-b5b7-86bbd5dd3450",
        "name": "选择线段工具",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "bb29b0d2-9f18-4809-99b3-54fff1cbb71e",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "e76590ec-1d0d-4be5-9af5-543f9b38a4ff"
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
            "id": "b8db4821-e248-4567-95f7-a2fef9e72205",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "e76590ec-1d0d-4be5-9af5-543f9b38a4ff"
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
            "id": "fd48f007-265f-48ec-95b5-baaefeda1176",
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
            "id": "c4a7a536-aae7-4d96-8438-09e57739871b",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "e76590ec-1d0d-4be5-9af5-543f9b38a4ff"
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
            "id": "b01e311d-fac5-47f6-8cf6-01d52deba0b9",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "c4a7a536-aae7-4d96-8438-09e57739871b",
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
            "moduleId": "c4a7a536-aae7-4d96-8438-09e57739871b"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-main",
        "id": "f77ecfc4-1080-4bf7-97ff-8097dc7c76b5",
        "name": "在左上角起笔",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "27700a8f-1768-4762-ad8c-65d6922b6c1a",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "e8a69b29-0974-413d-8c9a-651446651ef7"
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
            "id": "6f4c4c59-cd08-49fd-8e72-e9be5af814c9",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "e8a69b29-0974-413d-8c9a-651446651ef7"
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
            "id": "0afcb172-9ec1-4bd6-afac-fc0621681c27",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "在左上角起笔",
              "body": "在纸张左上角单击一次。鼠标引导指向真实纸角，缩放时也会跟随。点错位置可在主图右击取消后重试。",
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
            "id": "5fda7e7f-c241-4d52-9599-3e23f621e339",
            "label": "折序线段起笔检测",
            "enabled": true,
            "type": "core.diagramLineStart",
            "version": 1,
            "targetIds": [
              "e8a69b29-0974-413d-8c9a-651446651ef7"
            ],
            "config": {
              "tolerance": 1,
              "errorText": "请使用线段工具在指定顶点起笔；起笔位置有误可右击取消。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "97c7b449-3b02-4cf6-86da-9e75c344735b",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "5fda7e7f-c241-4d52-9599-3e23f621e339",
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
            "moduleId": "5fda7e7f-c241-4d52-9599-3e23f621e339"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-main",
        "id": "9b1bdf91-66e2-428c-82f7-fc46534703a5",
        "name": "在右下角完成绘线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "0452d9eb-b166-412d-aaf1-0587c9693fce",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "e8a69b29-0974-413d-8c9a-651446651ef7",
              "c4157e1e-e5e5-436b-a100-98a3fd9da3c2"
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
            "id": "be50173f-b274-4c98-997d-fffbaba49f85",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "e8a69b29-0974-413d-8c9a-651446651ef7",
              "c4157e1e-e5e5-436b-a100-98a3fd9da3c2"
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
            "id": "6d78edc3-00ff-4b7c-9ac3-72c78a45271e",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "在右下角完成绘线",
              "body": "移动到右下角并单击，完成这条对角谷折线。检测会核对画入本步的真实结果。画错时按 Ctrl+Z 撤销，再从左上角开始。",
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
            "id": "8cf6cc71-d448-4032-ab8e-b8a630d888f7",
            "label": "折序画线结果检测",
            "enabled": true,
            "type": "core.diagramLine",
            "version": 1,
            "targetIds": [
              "e8a69b29-0974-413d-8c9a-651446651ef7",
              "c4157e1e-e5e5-436b-a100-98a3fd9da3c2"
            ],
            "config": {
              "tolerance": 1,
              "errorText": "请按指定方向和线型画完两角之间的直线，画错可撤销重画",
              "style": "valley"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1400da40-6dbf-4988-a5cb-ce41607b2579",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "8cf6cc71-d448-4032-ab8e-b8a630d888f7",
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
            "moduleId": "8cf6cc71-d448-4032-ab8e-b8a630d888f7"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-main",
        "id": "f51ee406-1358-4871-b12f-648fac2d252c",
        "name": "查看绘线结果",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "775ca7e0-5f75-4b5d-9426-531d3c029ac4",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "e8a69b29-0974-413d-8c9a-651446651ef7",
              "c4157e1e-e5e5-436b-a100-98a3fd9da3c2"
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
            "id": "e5173a12-8459-43c8-b4dc-8a7557caa6ea",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "e8a69b29-0974-413d-8c9a-651446651ef7",
              "c4157e1e-e5e5-436b-a100-98a3fd9da3c2"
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
            "id": "8d999279-186f-4c9e-88a4-149829c32790",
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
        "id": "fa047edb-355b-4dc9-8813-7d9670505617",
        "kind": "ui",
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "phase": "main",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.lineType.valley",
          "role": "control"
        }
      },
      {
        "id": "e76590ec-1d0d-4be5-9af5-543f9b38a4ff",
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
        "id": "e8a69b29-0974-413d-8c9a-651446651ef7",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "businessStepId": "cc9376f4-186e-44fc-acbe-c91948f59bdb",
        "stateId": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "phase": "main",
        "viewportId": "diagram-main",
        "workspaceId": "diagram",
        "kind": "point",
        "locator": {
          "position": "0,0",
          "sourceIds": [
            "03236f80-4781-4186-b6df-ce25795dd4d9",
            "97f799d5-b762-4919-b36f-fd3cdf2e6967"
          ]
        }
      },
      {
        "id": "c4157e1e-e5e5-436b-a100-98a3fd9da3c2",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "businessStepId": "cc9376f4-186e-44fc-acbe-c91948f59bdb",
        "stateId": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "phase": "main",
        "viewportId": "diagram-main",
        "workspaceId": "diagram",
        "kind": "point",
        "locator": {
          "position": "100000000,100000000",
          "sourceIds": [
            "07b01110-d799-4685-90a5-74ba1920c37f",
            "d51d9b05-1cb3-47d0-9bc1-e7a406adc406"
          ]
        }
      }
    ],
    "names": {
      "fa047edb-355b-4dc9-8813-7d9670505617": "谷线",
      "e76590ec-1d0d-4be5-9af5-543f9b38a4ff": "线段工具",
      "e8a69b29-0974-413d-8c9a-651446651ef7": "左上角",
      "c4157e1e-e5e5-436b-a100-98a3fd9da3c2": "右下角"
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