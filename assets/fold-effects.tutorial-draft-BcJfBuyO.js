var e=`{
  "format": "zhezhi-tutorial-draft",
  "version": 2,
  "draft": {
    "id": "f661f989-9d0f-4e92-8cf6-d915da3045e3",
    "title": "认识折叠和预折的区别",
    "steps": [
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-window",
        "id": "317de250-3df8-452f-ae18-90424a8193a7",
        "name": "选择谷线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "ea21c044-1839-430b-88d2-b9b26e85c168",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "4dbb4bcf-aebe-4b32-a230-8fb10d356809"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "7b30d0e9-453f-44e1-b11b-c7f191c740a8",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "4dbb4bcf-aebe-4b32-a230-8fb10d356809"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "92f6fa10-23a6-4b3d-963b-24c9b1e68f13",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "4dbb4bcf-aebe-4b32-a230-8fb10d356809"
            ],
            "config": {
              "title": "",
              "body": "点击「谷线」。先用一条谷线演示预折，看看它怎样留下折痕。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "54a89040-92fa-49e4-b945-777048f52682",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "4dbb4bcf-aebe-4b32-a230-8fb10d356809"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击高亮的「谷线」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4be36b16-2b0b-4b51-921c-2c94a4b52ab8",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "54a89040-92fa-49e4-b945-777048f52682"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-window",
        "id": "681315b6-2838-4e40-b04c-3237d9d75742",
        "name": "设置预折",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "92383a4c-92f7-4630-b31b-fb4c200d8a34",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "a86f7ccb-9d67-4ac4-bec8-42ab955d3803"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "2181925b-5e9c-40ef-bdd9-1233b5b787ac",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "a86f7ccb-9d67-4ac4-bec8-42ab955d3803"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "cb1e6ec8-b093-451a-8d62-0e714a5b30d2",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "a86f7ccb-9d67-4ac4-bec8-42ab955d3803"
            ],
            "config": {
              "title": "",
              "body": "点「预折」。纸会沿谷线折起再展开，留下一条定位用的折痕。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "dfac64b1-785d-4db9-9c74-e0198c120c6a",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "a86f7ccb-9d67-4ac4-bec8-42ab955d3803"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击高亮的「预折」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4bad4f92-ff7f-4a8b-8f23-4514bafde51a",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "dfac64b1-785d-4db9-9c74-e0198c120c6a"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-window",
        "id": "c9ace54f-edd6-4f77-84c7-ee50d3847384",
        "name": "选择线段工具",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "42c7e10f-3e19-4fd8-8ebc-e3cffb86e8a2",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "163bdfe0-535f-4a8f-8fb3-9966dcdc9086"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "7d4776b5-3d90-4c21-83ab-53d126b77f16",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "163bdfe0-535f-4a8f-8fb3-9966dcdc9086"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "b6cb30de-8c16-4f65-8918-3ad6f02d6e09",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "163bdfe0-535f-4a8f-8fb3-9966dcdc9086"
            ],
            "config": {
              "title": "",
              "body": "点「线段」，准备连接两个相对的纸角。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "60fa6659-a7b1-4108-82ac-4ed51ab42213",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "163bdfe0-535f-4a8f-8fb3-9966dcdc9086"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击高亮的「线段」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a29a1b57-f55b-45ed-a2a1-ee65a67ee6f2",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "60fa6659-a7b1-4108-82ac-4ed51ab42213"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-main",
        "id": "b77a7906-edd5-4e10-b597-3521ce2f9a54",
        "name": "画预折谷线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "047a89e4-ca01-4ed2-b47f-407637a30733",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "d32913d8-aae3-44f0-bc00-3ab1c72d9035",
              "1f8fa2dc-077e-4019-837b-66b3ce6f2857"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
            "id": "16609a35-b13c-4a7c-9345-34b04681dcb1",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "d32913d8-aae3-44f0-bc00-3ab1c72d9035",
              "1f8fa2dc-077e-4019-837b-66b3ce6f2857"
            ],
            "config": {
              "gesture": "click",
              "duration": 3200,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "5e78992f-dce9-4d52-add5-69037a43dfbf",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "先点左上角，再点右下角，画出预折谷线。",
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
            "id": "f6158a5e-821f-49e1-b883-b189b0cf4d6f",
            "label": "折序画线结果检测",
            "enabled": true,
            "type": "core.diagramLine",
            "version": 1,
            "targetIds": [
              "d32913d8-aae3-44f0-bc00-3ab1c72d9035",
              "1f8fa2dc-077e-4019-837b-66b3ce6f2857"
            ],
            "config": {
              "tolerance": 1,
              "errorText": "请撤销错误的线，按提示的起点和终点重新画线。",
              "style": "valley"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "81275e9f-1291-4c11-8473-efbd3349b51f",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "result": "drawn",
              "checkLine": true,
              "style": "valley",
              "effect": "precrease",
              "x1": 0,
              "y1": 0,
              "x2": 200,
              "y2": 200,
              "tolerance": 1,
              "checkSide": false,
              "x": 0,
              "y": 0,
              "errorText": "核对谷线和「预折」效果。多画或画错时，按 Ctrl+Z 撤销后重新画。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ed2bddd2-8e50-4dd1-9d55-b422e37e851c",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "op": "all",
            "children": [
              {
                "op": "leaf",
                "moduleId": "f6158a5e-821f-49e1-b883-b189b0cf4d6f"
              },
              {
                "op": "leaf",
                "moduleId": "81275e9f-1291-4c11-8473-efbd3349b51f"
              }
            ]
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-window",
        "id": "4d7ab8b9-4f72-4427-88f6-3c3c9cdf7253",
        "name": "看纸折起再展开",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "96171ac5-1b8c-42a5-8dcf-a34bcc2e68f1",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "9f14c67c-a505-48ed-a2e7-e9daff5563c5"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "27a5d41e-3a07-4692-8fd9-8671d3828280",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "9f14c67c-a505-48ed-a2e7-e9daff5563c5"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "58329630-ff5d-437c-82a9-d0069cfc244c",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "9f14c67c-a505-48ed-a2e7-e9daff5563c5"
            ],
            "config": {
              "title": "",
              "body": "打开「步骤动画」，从头播放。注意纸最后是否展开，看完后关闭动画。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "09281c38-02ab-44e3-a01d-d339b1c9c427",
            "label": "观看步骤动画",
            "enabled": true,
            "type": "core.stepAnimation",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "errorText": "请打开本步动画，从头播放到结束，再关闭动画窗口。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "fed17ddf-f1c5-4799-809c-2cabf852f1ba",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "09281c38-02ab-44e3-a01d-d339b1c9c427"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-window",
        "id": "c8f082d0-af4e-4f1a-96ea-489ee3856045",
        "name": "进入折序第 2 步",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "198e516a-9192-4d66-84c0-fec9e35f8a87",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "d9164a57-96e9-44b8-98cd-475639afe0d8"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "c3a11ccb-6563-436f-b7b4-e5ac537dac7a",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "d9164a57-96e9-44b8-98cd-475639afe0d8"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1bd81b90-2186-4e42-81e5-bee3c2382266",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "d9164a57-96e9-44b8-98cd-475639afe0d8"
            ],
            "config": {
              "title": "",
              "body": "点「下一步」。预折已经展开，看看主图和纸上留下的折痕。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a22e626a-3229-404e-a645-c7b54f44db26",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "result": "solved",
              "checkLine": true,
              "style": "valley",
              "effect": "precrease",
              "x1": 0,
              "y1": 0,
              "x2": 200,
              "y2": 200,
              "tolerance": 1,
              "checkSide": false,
              "x": 0,
              "y": 0,
              "errorText": "核对谷线和「预折」效果。多画或画错时，按 Ctrl+Z 撤销后重新画。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "328a4f25-6d43-4d0a-8923-4b22329cfcaf",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "a22e626a-3229-404e-a645-c7b54f44db26"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-main",
        "id": "49a21f2d-ce5d-4df0-84ec-efaf46fa34ee",
        "name": "预折留下了什么？",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "7e0b395e-f225-44c6-ad02-5403737016d4",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "纸还是正方形，第一条对角线留在了纸上。预折方便后面定位。点「确认并继续」，试试真正折过去。",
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
          }
        ],
        "completion": {
          "mode": "manual"
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-window",
        "id": "c56e7e4e-9449-409f-a532-13eb986abdec",
        "name": "仍然使用谷线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "b19cfc1b-a179-49ff-9d0f-2bbafc789a29",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "4dbb4bcf-aebe-4b32-a230-8fb10d356809"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "79817a1b-4656-46f0-854b-49f8baf2543c",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "4dbb4bcf-aebe-4b32-a230-8fb10d356809"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "7ce3e309-6949-48ed-b962-a29a3f1f5b1a",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "4dbb4bcf-aebe-4b32-a230-8fb10d356809"
            ],
            "config": {
              "title": "",
              "body": "再点「谷线」。这次保持谷折方向，只改变折线效果。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "2c81d84b-86bc-4393-bab7-796e6cb3b8ec",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "4dbb4bcf-aebe-4b32-a230-8fb10d356809"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击高亮的「谷线」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4776464a-b06e-47db-91a4-ffb280b0cf48",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "2c81d84b-86bc-4393-bab7-796e6cb3b8ec"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-window",
        "id": "6aa9f368-5873-4b92-bafa-b6ed1dff6b68",
        "name": "改为折叠",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "8886229f-5899-49bb-960c-3da7ecab044d",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "e7ac3af6-f092-4f77-8a3a-3b1ba5db089d"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "0a3b424d-c436-493f-9962-75e8c80b3f81",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "e7ac3af6-f092-4f77-8a3a-3b1ba5db089d"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "2f1d862b-2040-4960-a393-c6cd776f1c5f",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "e7ac3af6-f092-4f77-8a3a-3b1ba5db089d"
            ],
            "config": {
              "title": "",
              "body": "点「折叠」。这一次，纸折过去以后会保持合拢。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "46c502a1-a399-487d-a01c-d4a3dc3a4546",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "e7ac3af6-f092-4f77-8a3a-3b1ba5db089d"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击高亮的「折叠」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "d331ccfc-e76e-40f1-bffe-6d9f445d3b0b",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "46c502a1-a399-487d-a01c-d4a3dc3a4546"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-window",
        "id": "95f7985d-942c-448b-bbc1-7322a431e0f2",
        "name": "选择线段工具",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "a85afe18-2a42-493d-8827-6c1fe61238b4",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "163bdfe0-535f-4a8f-8fb3-9966dcdc9086"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1fe86d25-d435-45de-9023-e8a759e6d554",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "163bdfe0-535f-4a8f-8fb3-9966dcdc9086"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ee113c1a-f264-4653-8716-2ad06e84805d",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "163bdfe0-535f-4a8f-8fb3-9966dcdc9086"
            ],
            "config": {
              "title": "",
              "body": "点「线段」，准备画另一条对角线。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "9c1dc013-a262-4b8e-a4af-2b24c4388515",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "163bdfe0-535f-4a8f-8fb3-9966dcdc9086"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击高亮的「线段」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "6ddad5c3-81b4-4f8b-a15f-25530862b5cb",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "9c1dc013-a262-4b8e-a4af-2b24c4388515"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-main",
        "id": "55bd0055-60ed-4c4c-bb9a-dbf0287d517f",
        "name": "画折叠谷线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "89cebc27-7011-4858-a1f2-f8252051cb93",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "13af17e4-377d-4b18-b4a7-ea20000c5d14",
              "e403983a-cb2f-48ea-9878-76ddfff305eb"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
            "id": "685978e2-5439-48c5-970f-e4f8e1beca56",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "13af17e4-377d-4b18-b4a7-ea20000c5d14",
              "e403983a-cb2f-48ea-9878-76ddfff305eb"
            ],
            "config": {
              "gesture": "click",
              "duration": 3200,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1ab1ddd2-aa77-40e2-be13-9dd324d71f65",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "先点左下角，再点右上角，画出与预折线交叉的谷线。",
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
            "id": "92380a4b-02db-4843-8542-13d26369de36",
            "label": "折序画线结果检测",
            "enabled": true,
            "type": "core.diagramLine",
            "version": 1,
            "targetIds": [
              "13af17e4-377d-4b18-b4a7-ea20000c5d14",
              "e403983a-cb2f-48ea-9878-76ddfff305eb"
            ],
            "config": {
              "tolerance": 1,
              "errorText": "请撤销错误的线，按提示的起点和终点重新画线。",
              "style": "valley"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "f214601f-bede-4835-b4f2-4bd8ba92f549",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "result": "drawn",
              "checkLine": true,
              "style": "valley",
              "effect": "fold",
              "x1": 0,
              "y1": 200,
              "x2": 200,
              "y2": 0,
              "tolerance": 1,
              "checkSide": false,
              "x": 0,
              "y": 0,
              "errorText": "核对谷线和「折叠」效果。多画或画错时，按 Ctrl+Z 撤销后重新画。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "d6044b55-b797-4e94-8033-ac1396c155a6",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "op": "all",
            "children": [
              {
                "op": "leaf",
                "moduleId": "92380a4b-02db-4843-8542-13d26369de36"
              },
              {
                "op": "leaf",
                "moduleId": "f214601f-bede-4835-b4f2-4bd8ba92f549"
              }
            ]
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-window",
        "id": "1f00c03f-6547-4ce7-9dff-ab693c8306ab",
        "name": "看纸折起后停住",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "1a2eaece-a6d3-4fc9-96ee-76ca1fbcddc9",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "9f14c67c-a505-48ed-a2e7-e9daff5563c5"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a57bcdd2-8e63-4241-ab4d-ef7ae719a023",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "9f14c67c-a505-48ed-a2e7-e9daff5563c5"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ac067b00-2d93-49c2-9528-98fa0022d064",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "9f14c67c-a505-48ed-a2e7-e9daff5563c5"
            ],
            "config": {
              "title": "",
              "body": "打开「步骤动画」，从头播放。这次观察纸停在哪里，看完后关闭动画。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "c3a2ed68-8fd0-4783-b9b6-2c3f913f33b1",
            "label": "观看步骤动画",
            "enabled": true,
            "type": "core.stepAnimation",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "errorText": "请打开本步动画，从头播放到结束，再关闭动画窗口。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "8036791a-e8b9-4493-a953-1f78a1891ff0",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "c3a2ed68-8fd0-4783-b9b6-2c3f913f33b1"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-window",
        "id": "957999e0-0884-4051-958d-945ac2f8a035",
        "name": "试着直接进入下一步",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "2aedd969-75ef-4c08-8db7-f37d6a61491a",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "d9164a57-96e9-44b8-98cd-475639afe0d8"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "36320d7b-546b-4ce4-b030-2e5256f7fb79",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "d9164a57-96e9-44b8-98cd-475639afe0d8"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "2933400e-df7a-44d7-8c87-baeef116453a",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "d9164a57-96e9-44b8-98cd-475639afe0d8"
            ],
            "config": {
              "title": "",
              "body": "先点「下一步」。这次有一侧要翻过去，软件会问你哪一侧要留在原处。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "376d7917-ab69-4a2b-8b81-4f18aaeb34e5",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "result": "fixed-required",
              "checkLine": true,
              "style": "valley",
              "effect": "fold",
              "x1": 0,
              "y1": 200,
              "x2": 200,
              "y2": 0,
              "tolerance": 1,
              "checkSide": false,
              "x": 0,
              "y": 0,
              "errorText": "核对谷线和「折叠」效果。多画或画错时，按 Ctrl+Z 撤销后重新画。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "d2bad4dc-f876-47ce-bfdb-4d9b18a337c9",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "376d7917-ab69-4a2b-8b81-4f18aaeb34e5"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-main",
        "id": "42703339-1e88-4160-a5e9-778f7feb0469",
        "name": "先固定左上半边",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "4c67b683-91ae-4030-9a8b-335cfae67074",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "362a6fd1-dac4-4421-a478-789bdc4d0537"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
            "id": "f3975243-fb4f-4d76-a694-cf8733275007",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "362a6fd1-dac4-4421-a478-789bdc4d0537"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "2778d0f4-fb04-4f64-839a-593670f26205",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "点主图左上半边，例如圆圈内，避开折痕。固定的一侧将留在原处。",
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
            "id": "522c34e3-cde6-4a51-9954-f547a66dcf25",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "result": "fixed",
              "checkLine": true,
              "style": "valley",
              "effect": "fold",
              "x1": 0,
              "y1": 200,
              "x2": 200,
              "y2": 0,
              "tolerance": 1,
              "checkSide": true,
              "x": 40,
              "y": 60,
              "errorText": "固定侧不对。点击「重新选面」或「重选固定纸面」，再点主图左上半边，避开折痕。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "b4a8bf96-a9a5-41c2-aaae-74d66d14eb14",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "522c34e3-cde6-4a51-9954-f547a66dcf25"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-window",
        "id": "408a52ad-178f-40ec-a1a0-832069ada029",
        "name": "把右下半边折过去",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "7a1a0503-790b-4acd-8fe2-59c37e6cab04",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "d9164a57-96e9-44b8-98cd-475639afe0d8"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "5623920c-a630-44d3-8835-9d81f8a4e94b",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "d9164a57-96e9-44b8-98cd-475639afe0d8"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "2766e296-1953-468f-a43d-819317141bba",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "d9164a57-96e9-44b8-98cd-475639afe0d8"
            ],
            "config": {
              "title": "",
              "body": "点击「下一步」，看看右下半边怎样折到左上半边。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "2aaddd6c-c3ed-47fc-90bb-8195940c8847",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "result": "solved",
              "checkLine": true,
              "style": "valley",
              "effect": "fold",
              "x1": 0,
              "y1": 200,
              "x2": 200,
              "y2": 0,
              "tolerance": 1,
              "checkSide": true,
              "x": 40,
              "y": 60,
              "errorText": "核对谷线和「折叠」效果。多画或画错时，按 Ctrl+Z 撤销后重新画。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "d536541d-241b-459a-b75c-bbe09e6a1180",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "2aaddd6c-c3ed-47fc-90bb-8195940c8847"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-main",
        "id": "ae09079b-fbe2-4679-8f43-8f9b03b78cca",
        "name": "观察第一次折叠",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "4b164c08-4f6b-4fc0-96fa-dfca69cfebe5",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "左上半边留在原位，右下半边翻了过去，两层纸叠成三角形。记住它的方向，再试试固定另一侧。",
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
          }
        ],
        "completion": {
          "mode": "manual"
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-window",
        "id": "aef1f261-b002-4dc9-9211-d816c24f23a3",
        "name": "删掉第 3 步，回到第 2 步",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "2568a45d-9ac1-439a-b341-7a1f44b493f0",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "2089d2b0-152f-4073-838b-5fe7c7aea398"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e5cc4cb0-843e-4087-a341-eff9b4e4756c",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "2089d2b0-152f-4073-838b-5fe7c7aea398"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ceec5b3b-1677-4dc2-b64c-0d6aaab52c9a",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "2089d2b0-152f-4073-838b-5fe7c7aea398"
            ],
            "config": {
              "title": "",
              "body": "点步骤列表里的「删除」。只删除刚生成的第 3 步，第 2 步画好的折线仍会保留。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "99682bf7-ce6b-4c6b-bf7c-9c9d7714a57e",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "result": "deleted",
              "checkLine": true,
              "style": "valley",
              "effect": "fold",
              "x1": 0,
              "y1": 200,
              "x2": 200,
              "y2": 0,
              "tolerance": 1,
              "checkSide": false,
              "x": 0,
              "y": 0,
              "errorText": "核对谷线和「折叠」效果。多画或画错时，按 Ctrl+Z 撤销后重新画。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4434ee54-65bd-4ef9-abbc-6f79136f4802",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "99682bf7-ce6b-4c6b-bf7c-9c9d7714a57e"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-window",
        "id": "d4ea74db-4a11-402b-8a0b-b1dcfd3efb45",
        "name": "重新选择固定纸面",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "6ff14bf0-fce7-40c6-a214-f9344f7add30",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "469dda8c-0c79-4cb9-b681-765f9bdeef39"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4f273285-f7dd-4e76-abfc-308dc181df3f",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "469dda8c-0c79-4cb9-b681-765f9bdeef39"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "dc7c7cf4-7be5-4b4e-bb57-eb6e691c532a",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "469dda8c-0c79-4cb9-b681-765f9bdeef39"
            ],
            "config": {
              "title": "",
              "body": "在第 2 步点击「固定纸面」重新选面。保持刚才的谷线不变，只改固定侧。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1459005d-9aff-4ca1-90ea-e51784e10108",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "469dda8c-0c79-4cb9-b681-765f9bdeef39"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击高亮的「重新选面」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "371fac73-4e2f-4938-bf33-ef6ce13ccdbd",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "1459005d-9aff-4ca1-90ea-e51784e10108"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-main",
        "id": "ae67776e-5d28-4543-9478-5dbe78c03d60",
        "name": "这次固定右下半边",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "c132b5d9-5190-4d53-875a-4dfb8d3fb073",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "40b30e7a-e18e-45c6-b50b-de967b610b5f"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
            "id": "5e61e7f2-a6bf-41f5-b249-e76cec412078",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "40b30e7a-e18e-45c6-b50b-de967b610b5f"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e14d3707-e5c4-489d-98a5-0ce8b7a293ea",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "点主图右下半边，例如圆圈内。猜猜这次会是哪一半翻过去？",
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
            "id": "8285abf3-a918-482d-b4ca-253bf40e003e",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "result": "fixed",
              "checkLine": true,
              "style": "valley",
              "effect": "fold",
              "x1": 0,
              "y1": 200,
              "x2": 200,
              "y2": 0,
              "tolerance": 1,
              "checkSide": true,
              "x": 160,
              "y": 140,
              "errorText": "固定侧不对。点击「重新选面」或「重选固定纸面」，再点主图右下半边，避开折痕。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e286de56-f7f1-4036-b6f1-27c684183df7",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "8285abf3-a918-482d-b4ca-253bf40e003e"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-window",
        "id": "62684c4a-ee65-4f91-8087-d436d9e78ca6",
        "name": "再算一次第 3 步",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "48967d51-27a6-40c9-a12b-6036a7786535",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "d9164a57-96e9-44b8-98cd-475639afe0d8"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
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
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "29efe4a2-4be7-4dee-b972-3b928486f88c",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "d9164a57-96e9-44b8-98cd-475639afe0d8"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "3fd6da19-167c-405a-8cf7-1415f851a8c6",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "d9164a57-96e9-44b8-98cd-475639afe0d8"
            ],
            "config": {
              "title": "",
              "body": "再次点击「下一步」，对比三角形的位置和朝向。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ff591046-15c2-42ef-b2c8-4c9e83a68df9",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "result": "solved",
              "checkLine": true,
              "style": "valley",
              "effect": "fold",
              "x1": 0,
              "y1": 200,
              "x2": 200,
              "y2": 0,
              "tolerance": 1,
              "checkSide": true,
              "x": 160,
              "y": 140,
              "errorText": "核对谷线和「折叠」效果。多画或画错时，按 Ctrl+Z 撤销后重新画。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "d522261e-b469-436f-92a3-72f027032bfa",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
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
            "moduleId": "ff591046-15c2-42ef-b2c8-4c9e83a68df9"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "viewportId": "diagram-main",
        "id": "7f8cbad2-9171-42cb-a3b9-75d4e4865088",
        "name": "同一条谷线，两种固定结果",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "8c316ac6-c1d1-4a69-a19e-850bbe420164",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "现在右下半边留在原处，左上半边翻了过去。预折会展开并留下折痕，折叠会保持合拢。固定纸面决定哪一侧不动。",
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
          }
        ],
        "completion": {
          "mode": "manual"
        }
      }
    ],
    "targets": [
      {
        "id": "4dbb4bcf-aebe-4b32-a230-8fb10d356809",
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.lineType.valley",
          "role": "control"
        }
      },
      {
        "id": "163bdfe0-535f-4a8f-8fb3-9966dcdc9086",
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.tool.line",
          "role": "control"
        }
      },
      {
        "id": "a86f7ccb-9d67-4ac4-bec8-42ab955d3803",
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.fold.precrease",
          "role": "control"
        }
      },
      {
        "id": "e7ac3af6-f092-4f77-8a3a-3b1ba5db089d",
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.fold.fold",
          "role": "control"
        }
      },
      {
        "id": "9f14c67c-a505-48ed-a2e7-e9daff5563c5",
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.project.animation",
          "role": "control"
        }
      },
      {
        "id": "d9164a57-96e9-44b8-98cd-475639afe0d8",
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.step.next",
          "role": "control"
        }
      },
      {
        "id": "2089d2b0-152f-4073-838b-5fe7c7aea398",
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.step.delete",
          "role": "control"
        }
      },
      {
        "id": "469dda8c-0c79-4cb9-b681-765f9bdeef39",
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.paper.pickFixed",
          "role": "control"
        }
      },
      {
        "id": "d32913d8-aae3-44f0-bc00-3ab1c72d9035",
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "phase": "main",
        "kind": "point",
        "viewportId": "diagram-main",
        "diagramStep": 1,
        "locator": {
          "drawingPoint": "model",
          "x": 0,
          "y": 0
        },
        "geometryHint": {
          "points": [
            [
              0,
              0
            ]
          ]
        }
      },
      {
        "id": "1f8fa2dc-077e-4019-837b-66b3ce6f2857",
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "phase": "main",
        "kind": "point",
        "viewportId": "diagram-main",
        "diagramStep": 1,
        "locator": {
          "drawingPoint": "model",
          "x": 200,
          "y": 200
        },
        "geometryHint": {
          "points": [
            [
              200,
              200
            ]
          ]
        }
      },
      {
        "id": "13af17e4-377d-4b18-b4a7-ea20000c5d14",
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "phase": "main",
        "kind": "point",
        "viewportId": "diagram-main",
        "diagramStep": 2,
        "locator": {
          "drawingPoint": "model",
          "x": 0,
          "y": 200
        },
        "geometryHint": {
          "points": [
            [
              0,
              200
            ]
          ]
        }
      },
      {
        "id": "e403983a-cb2f-48ea-9878-76ddfff305eb",
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "phase": "main",
        "kind": "point",
        "viewportId": "diagram-main",
        "diagramStep": 2,
        "locator": {
          "drawingPoint": "model",
          "x": 200,
          "y": 0
        },
        "geometryHint": {
          "points": [
            [
              200,
              0
            ]
          ]
        }
      },
      {
        "id": "362a6fd1-dac4-4421-a478-789bdc4d0537",
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "phase": "main",
        "kind": "region",
        "viewportId": "diagram-main",
        "diagramStep": 2,
        "locator": {
          "shape": "circle",
          "points": [
            [
              40,
              60
            ],
            [
              49,
              60
            ]
          ]
        }
      },
      {
        "id": "40b30e7a-e18e-45c6-b50b-de967b610b5f",
        "workspaceId": "diagram",
        "documentRef": "exercise-diagonals",
        "phase": "main",
        "kind": "region",
        "viewportId": "diagram-main",
        "diagramStep": 2,
        "locator": {
          "shape": "circle",
          "points": [
            [
              160,
              140
            ],
            [
              169,
              140
            ]
          ]
        }
      }
    ],
    "names": {
      "4dbb4bcf-aebe-4b32-a230-8fb10d356809": "谷线",
      "163bdfe0-535f-4a8f-8fb3-9966dcdc9086": "线段",
      "a86f7ccb-9d67-4ac4-bec8-42ab955d3803": "预折",
      "e7ac3af6-f092-4f77-8a3a-3b1ba5db089d": "折叠",
      "9f14c67c-a505-48ed-a2e7-e9daff5563c5": "步骤动画",
      "d9164a57-96e9-44b8-98cd-475639afe0d8": "下一步",
      "2089d2b0-152f-4073-838b-5fe7c7aea398": "删除本步骤",
      "469dda8c-0c79-4cb9-b681-765f9bdeef39": "重新选面",
      "d32913d8-aae3-44f0-bc00-3ab1c72d9035": "左上纸角",
      "1f8fa2dc-077e-4019-837b-66b3ce6f2857": "右下纸角",
      "13af17e4-377d-4b18-b4a7-ea20000c5d14": "左下纸角",
      "e403983a-cb2f-48ea-9878-76ddfff305eb": "右上纸角",
      "362a6fd1-dac4-4421-a478-789bdc4d0537": "左上半张纸",
      "40b30e7a-e18e-45c6-b50b-de967b610b5f": "右下半张纸"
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